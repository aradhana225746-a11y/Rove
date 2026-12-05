export function OpportunityHero() {
  return (
    <div className="hero-stage">
      <div className="hero hero-wordmark">
        <div className="hero-copy">
          <h1 aria-label="ROVE.">
            <span className="hero-line" aria-hidden="true">
              {["R", "O", "V", "E", "."].map((letter, index) =>
                <span className="hero-letter" key={index}>{letter}</span>
              )}
            </span>
          </h1>
        </div>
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
