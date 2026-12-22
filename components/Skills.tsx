import { skillGroups } from "@/data/skills";

export function Skills() {
  return (
    <section className="band" id="skills">
      <h2>Skills</h2>
      <dl className="columns facts">
        {skillGroups.map((group) => (
          <div key={group.title} data-part>
            <dt>{group.title}</dt>
            <dd>
              <ul>
                {group.skills.map((skill) => (
                  <li key={skill}>{skill}</li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
