import { ScrollReveal } from "./ScrollReveal";
import { SectionHeader } from "./SectionHeader";

export function About() {
  return (
    <section className="section" id="about">
      <div className="about-layout">
        <div className="about-main">
          <SectionHeader
            eyebrow="About"
            title="About Me"
          />

          <ScrollReveal className="about-copy">
            <p>
              I’m a second year Computer Engineering student at McMaster University focused on projects
              that connect code and electronics, within real-world constraints.
            </p>

            <p>
              My work includes embedded projects, drone tracking research, PCB design,
              accelerator science experience, among various other work.
            </p>
          </ScrollReveal>
        </div>

        <ScrollReveal className="principles-card" delay={0.08}>
          <p className="panel-label">Currently</p>
          <p className="principles-now">
            Developing the HMI and CAN bus data logger at McMaster EcoCAR.
          </p>

          <p className="panel-label">Focus Areas</p>
          <ul>
            <li>Embedded systems and firmware</li>
            <li>UAVs, autonomy, and robotics</li>
            <li>PCB design and power electronics</li>
          </ul>
        </ScrollReveal>
      </div>
    </section>
  );
}