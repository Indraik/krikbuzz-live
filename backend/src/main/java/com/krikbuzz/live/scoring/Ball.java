package com.krikbuzz.live.scoring;

import com.krikbuzz.live.match.Match;
import com.krikbuzz.live.team.Player;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import jakarta.persistence.PrePersist;
import java.time.temporal.ChronoUnit;

@Entity
@Table(name = "balls")
public class Ball {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id", nullable = false)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "match_id", nullable = false)
    private Match match;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "innings_id", nullable = false)
    private Innings innings;

    @Column(name = "seq", nullable = false)
    private long seq;

    @Column(name = "over_number", nullable = false)
    private int overNumber;

    @Column(name = "delivery_number", nullable = false)
    private int deliveryNumber;

    @Column(name = "legal_ball_count_after", nullable = false)
    private int legalBallCountAfter;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "striker_id", nullable = false)
    private Player striker;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "non_striker_id", nullable = false)
    private Player nonStriker;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "bowler_id", nullable = false)
    private Player bowler;

    @Column(name = "batter_runs", nullable = false)
    private int batterRuns;

    @Enumerated(EnumType.STRING)
    @Column(name = "extra_type", nullable = false, length = 16)
    private ExtraType extraType;

    @Column(name = "extra_runs", nullable = false)
    private int extraRuns;

    @Column(name = "total_runs", nullable = false)
    private int totalRuns;

    @Column(name = "is_legal", nullable = false)
    private boolean isLegal;

    @Column(name = "is_wicket", nullable = false)
    private boolean isWicket;

    @Enumerated(EnumType.STRING)
    @Column(name = "wicket_type", length = 24)
    private WicketType wicketType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "dismissed_player_id")
    private Player dismissedPlayer;

    @Column(name = "score_after", nullable = false)
    private int scoreAfter;

    @Column(name = "wickets_after", nullable = false)
    private int wicketsAfter;

    @PrePersist
    void timestamp() {
        createdAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
    }

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public Long getId() {
        return id;
    }

    public Match getMatch() {
        return match;
    }

    public void setMatch(Match match) {
        this.match = match;
    }

    public Innings getInnings() {
        return innings;
    }

    public void setInnings(Innings innings) {
        this.innings = innings;
    }

    public long getSeq() {
        return seq;
    }

    public void setSeq(long seq) {
        this.seq = seq;
    }

    public int getOverNumber() {
        return overNumber;
    }

    public void setOverNumber(int overNumber) {
        this.overNumber = overNumber;
    }

    public int getDeliveryNumber() {
        return deliveryNumber;
    }

    public void setDeliveryNumber(int deliveryNumber) {
        this.deliveryNumber = deliveryNumber;
    }

    public int getLegalBallCountAfter() {
        return legalBallCountAfter;
    }

    public void setLegalBallCountAfter(int legalBallCountAfter) {
        this.legalBallCountAfter = legalBallCountAfter;
    }

    public Player getStriker() {
        return striker;
    }

    public void setStriker(Player striker) {
        this.striker = striker;
    }

    public Player getNonStriker() {
        return nonStriker;
    }

    public void setNonStriker(Player nonStriker) {
        this.nonStriker = nonStriker;
    }

    public Player getBowler() {
        return bowler;
    }

    public void setBowler(Player bowler) {
        this.bowler = bowler;
    }

    public int getBatterRuns() {
        return batterRuns;
    }

    public void setBatterRuns(int batterRuns) {
        this.batterRuns = batterRuns;
    }

    public ExtraType getExtraType() {
        return extraType;
    }

    public void setExtraType(ExtraType extraType) {
        this.extraType = extraType;
    }

    public int getExtraRuns() {
        return extraRuns;
    }

    public void setExtraRuns(int extraRuns) {
        this.extraRuns = extraRuns;
    }

    public int getTotalRuns() {
        return totalRuns;
    }

    public void setTotalRuns(int totalRuns) {
        this.totalRuns = totalRuns;
    }

    public boolean isLegal() {
        return isLegal;
    }

    public void setLegal(boolean isLegal) {
        this.isLegal = isLegal;
    }

    public boolean isWicket() {
        return isWicket;
    }

    public void setWicket(boolean isWicket) {
        this.isWicket = isWicket;
    }

    public WicketType getWicketType() {
        return wicketType;
    }

    public void setWicketType(WicketType wicketType) {
        this.wicketType = wicketType;
    }

    public Player getDismissedPlayer() {
        return dismissedPlayer;
    }

    public void setDismissedPlayer(Player dismissedPlayer) {
        this.dismissedPlayer = dismissedPlayer;
    }

    public int getScoreAfter() {
        return scoreAfter;
    }

    public void setScoreAfter(int scoreAfter) {
        this.scoreAfter = scoreAfter;
    }

    public int getWicketsAfter() {
        return wicketsAfter;
    }

    public void setWicketsAfter(int wicketsAfter) {
        this.wicketsAfter = wicketsAfter;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
