export function About() {
  return (
    <section className="about" id="about">
      <h2>About me</h2>
      <div className="about-copy">
        <p>
          I’m a second year Computer Engineering student at McMaster University focused on projects
          that connect code and electronics, within real-world constraints.
        </p>
        <p>
          My work includes embedded projects, drone tracking research, PCB design,
          accelerator science experience, among various other work.
        </p>
      </div>
      <dl>
        <dt>Currently</dt>
        <dd>Developing the HMI and CAN bus data logger at McMaster EcoCAR.</dd>
        <dt>Focus areas</dt>
        <dd>Embedded systems and firmware</dd>
        <dd>UAVs, autonomy, and robotics</dd>
        <dd>PCB design and power electronics</dd>
      </dl>
    </section>
  );
}
