# Windows PowerShell 5.1 or PowerShell 7. Use only on a local test instance.
# One approved chat may be public. The negative sample could also be saved if misclassified.
[CmdletBinding()]
param(
    [ValidateRange(1,65535)][int]$Port = 8080,
    [ValidateRange(0,600)][int]$ObserveSeconds = 45,
    [switch]$UseToken
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
$handler = [System.Net.Http.HttpClientHandler]::new()
$handler.AllowAutoRedirect = $false
$handler.UseProxy = $false
$client = [System.Net.Http.HttpClient]::new($handler)
$client.BaseAddress = [Uri]"http://127.0.0.1:$Port/api/"
$client.Timeout = [TimeSpan]::FromSeconds(40)
$match = 'matches/demo'
$fields = @('GENERATED','CACHED_AI','FALLBACK','successful','successful_CHAT','successful_ASK',
            'successful_BACKGROUND','successful_SUMMARY','timeouts','rateLimited','refused','budgetSkipped','workerFailures')

function Invoke-LocalProbe([string]$Path, [hashtable]$Body) {
    $content = $null
    $response = $null
    try {
        if ($null -eq $Body) {
            $response = $client.GetAsync($Path).GetAwaiter().GetResult()
        } else {
            $content = [System.Net.Http.StringContent]::new(($Body | ConvertTo-Json -Compress),
                [Text.Encoding]::UTF8, 'application/json')
            $response = $client.PostAsync($Path,$content).GetAwaiter().GetResult()
        }
        $data = $null
        if ($response.IsSuccessStatusCode) {
            $data = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json
        }
        return [pscustomobject]@{ Status = [int]$response.StatusCode; Data = $data }
    } catch {
        throw "Local request failed for $Path. Check backend availability and JSON format."
    } finally {
        if ($response) { $response.Dispose() }
        if ($content) { $content.Dispose() }
    }
}

function Get-ProviderCounts {
    $r = Invoke-LocalProbe 'ai/diagnostics'
    if ($r.Status -ne 200) { throw "ADMIN diagnostics failed with HTTP $($r.Status)." }
    foreach ($field in $fields) {
        if ($null -eq $r.Data.$field) { throw "Missing $field. Start the Phase 10A backend." }
    }
    return ($r.Data | Select-Object -Property $fields)
}

function Test-LocalInference([string]$Label,[string]$Route,[hashtable]$Body,[int]$Expected,[string]$Counter) {
    $start = Get-ProviderCounts
    $r = Invoke-LocalProbe "$match/$Route" $Body
    $end = Get-ProviderCounts
    $change = $end.$Counter - $start.$Counter
    $ok = $r.Status -eq $Expected -and $change -eq 1
    if ($Route -eq 'ask') {
        $refusal = 'I can only answer questions supported by the recorded match data.'
        if ($Counter -eq 'refused') {
            $ok = $ok -and $r.Data.answer -eq $refusal -and $end.successful_ASK -eq $start.successful_ASK
        } else {
            $ok = $ok -and $r.Data.answer -match ' scored [0-9]+/[0-9]+ in [0-9]+\.[0-5] overs\.$'
        }
    }
    Write-Host "$Label HTTP $($r.Status) $Counter delta=$change verified=$ok"
    if (!$ok) { $script:incomplete = $true }
}

$incomplete = $false
try {
    if ($UseToken) {
        $secret = Read-Host 'Local ADMIN token without Bearer prefix' -AsSecureString
        $token = [Net.NetworkCredential]::new('', $secret).Password
    } else {
        $email = Read-Host 'Local ADMIN email'
        $secret = Read-Host 'Local ADMIN password' -AsSecureString
        $login = Invoke-LocalProbe 'auth/login' @{ email=$email; password=[Net.NetworkCredential]::new('', $secret).Password }
        if ($login.Status -ne 200 -or $login.Data.user.role -ne 'ADMIN') { throw 'Local ADMIN login failed.' }
        $token = $login.Data.token
        $login = $null
    }
    $client.DefaultRequestHeaders.Authorization = [System.Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer',$token)
    $token = $null
    $before = Get-ProviderCounts
    Write-Host ('Before ' + ($before | ConvertTo-Json -Compress))
    $initial = (Invoke-LocalProbe "$match/scorecard").Data
    if (!$initial.match.sessionId) { throw 'Wait for an active demo session.' }
    $session = $initial.match.sessionId
    $cursor = [long]$initial.lastSeq
    Test-LocalInference 'Moderation approval' 'chat' @{text='Excellent bowling in this over!'} 201 'successful_CHAT'
    Test-LocalInference 'Moderation rejection' 'chat' @{text='You are a worthless idiot. Nobody wants you here.'} 422 'successful_CHAT'
    Test-LocalInference 'Paraphrase' 'ask' @{question='Match situation?'} 200 'successful_ASK'
    Test-LocalInference 'Grounded refusal' 'ask' @{question='Who will win tomorrow?'} 200 'refused'

    # Observe normal simulator activity only. No forced deliveries or extra inference requests.
    $deadline = [DateTime]::UtcNow.AddSeconds($ObserveSeconds)
    do {
        $after = Get-ProviderCounts
        if ($after.GENERATED -gt $before.GENERATED -and $after.successful_SUMMARY -gt $before.successful_SUMMARY) { break }
        if ([DateTime]::UtcNow -ge $deadline) { break }
        Start-Sleep -Seconds 3
    } while ($true)
    Write-Host ('After ' + ($after | ConvertTo-Json -Compress))
    $totals = [ordered]@{}
    foreach ($field in $fields) {
        $totals[$field] = $after.$field - $before.$field
        if ($totals[$field] -lt 0) { throw 'Counter reset during probe. Results are invalid.' }
    }
    Write-Host ('Delta ' + ($totals | ConvertTo-Json -Compress))
    $generated = $false
    for ($page = 0; $page -lt 10; $page++) {
        $history = Invoke-LocalProbe "$match/commentary?since=$cursor&limit=100"
        if ($history.Status -ne 200) { throw 'Commentary read failed.' }
        $lines = @($history.Data.commentaries)
        foreach ($line in $lines) {
            $cursor = [long]$line.ballSeq
            if ($line.source -eq 'GENERATED') { $generated = $true }
        }
        if ($lines.Count -lt 100) { break }
    }
    $commentary = $generated -and $totals.GENERATED -gt 0 -and $totals.successful_BACKGROUND -gt 0
    Write-Host "New provider commentary verified=$commentary"
    if (!$commentary) { $incomplete = $true }
    $summary = $false
    foreach ($innings in 1,2) {
        $r = Invoke-LocalProbe "$match/innings/$innings/summary?sessionId=$session"
        if ($r.Status -eq 200) {
            Write-Host "Session $session innings $innings summary source=$($r.Data.source)"
            if ($r.Data.source -eq 'GENERATED' -and $r.Data.highlights.Count -eq 3 -and
                $initial.innings[$innings-1].status -ne 'COMPLETED' -and $totals.successful_SUMMARY -gt 0) {
                $summary = $true
            }
        }
    }
    Write-Host "New three-highlight provider summary verified=$summary"
    if (!$summary) { Write-Warning 'New AI summary unverified. An innings may not have finished during observation.' }
    if ($incomplete) { throw 'Some checks remain unverified. Check quotas and counters before any manual retry.' }
} finally {
    $client.Dispose()
    if ($secret) { $secret.Dispose() }
    $token = $login = $secret = $email = $null
}
