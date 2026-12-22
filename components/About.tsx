export function About() {
  return (
    <div className="band">
      <h2>About me</h2>
      <div className="columns">
        <div className="about-copy" data-part>
          <p>
            I’m a second year Computer Engineering student at McMaster University focused on projects
            that connect code and electronics, within real-world constraints.
          </p>
          <p>
            My work includes embedded projects, drone tracking research, PCB design,
            accelerator science experience, among various other work.
          </p>
        </div>
        <dl className="facts">
          <div data-part>
            <dt>Currently</dt>
            <dd>Developing the HMI and CAN bus data logger at McMaster EcoCAR</dd>
            <dd>Working on embedded perception at IEEE McMaster</dd>
          </div>
          <div data-part>
            <dt>Focus areas</dt>
            <dd>Embedded systems and firmware</dd>
            <dd>UAVs, autonomy, and robotics</dd>
            <dd>PCB design and power electronics</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
