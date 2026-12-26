package com.krikbuzz.live.summary;

import com.krikbuzz.live.commentary.ContentSource;
import com.krikbuzz.live.scoring.Innings;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.CreationTimestamp;

@Entity
@Table(name = "innings_summaries")
public class InningsSummary {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id", nullable = false)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "innings_id", nullable = false)
    private Innings innings;

    @Column(name = "summary_text", nullable = false, columnDefinition = "text")
    private String summaryText;

    @Column(name = "highlight_one", nullable = false, columnDefinition = "text")
    private String highlightOne;

    @Column(name = "highlight_two", nullable = false, columnDefinition = "text")
    private String highlightTwo;

    @Column(name = "highlight_three", nullable = false, columnDefinition = "text")
    private String highlightThree;

    @Enumerated(EnumType.STRING)
    @Column(name = "source", nullable = false, length = 16)
    private ContentSource source;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public Long getId() {
        return id;
    }

    public Innings getInnings() {
        return innings;
    }

    public void setInnings(Innings innings) {
        this.innings = innings;
    }

    public String getSummaryText() {
        return summaryText;
    }

    public void setSummaryText(String summaryText) {
        this.summaryText = summaryText;
    }

    public String getHighlightOne() {
        return highlightOne;
    }

    public void setHighlightOne(String highlightOne) {
        this.highlightOne = highlightOne;
    }

    public String getHighlightTwo() {
        return highlightTwo;
    }

    public void setHighlightTwo(String highlightTwo) {
        this.highlightTwo = highlightTwo;
    }

    public String getHighlightThree() {
        return highlightThree;
    }

    public void setHighlightThree(String highlightThree) {
        this.highlightThree = highlightThree;
    }

    public ContentSource getSource() {
        return source;
    }

    public void setSource(ContentSource source) {
        this.source = source;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
