export function OpportunityHero({ personalized }: { personalized: boolean }) {
  return (
    <div className="hero-stage">
    <div className="hero">
      <div className="hero-copy">
        <h1 aria-label="ROVE.">
          <span className="hero-line" aria-hidden="true"><span>ROVE.</span></span>
        </h1>
        <p>Explore scholarships, internships and programs{personalized ? " matched to your profile" : " from official sources"}.</p>
      </div>
      <span className="hero-starburst" aria-hidden="true">
        <span className="radar-face" />
        <span className="radar-label">NEXT</span>
      </span>
      <span className="hero-spark hero-spark-blue" aria-hidden="true" />
      <span className="hero-spark hero-spark-yellow" aria-hidden="true" />
    </div>
    </div>
  );
}

const topics = ["SCHOLARSHIPS", "INTERNSHIPS", "RESEARCH", "FELLOWSHIPS", "GLOBAL OPPORTUNITIES"];

export function OpportunityMarquee() {
  return (
    <div className="opportunity-marquee" aria-hidden="true">
      <div className="marquee-track">
        {[0, 1].map(copy => (
          <div className="marquee-group" key={copy}>
            {topics.map(topic => <span key={topic}>{topic}<span className="marquee-separator">✳︎</span></span>)}
          </div>
        ))}
      </div>
    </div>
  );
}
