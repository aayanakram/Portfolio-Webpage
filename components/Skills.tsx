import { skillGroups } from "@/data/skills";

export function Skills() {
  return (
    <section className="band" id="skills">
      <h2>Skills</h2>
      <dl className="skills">
        {skillGroups.map((group) => (
          <div key={group.title}>
            <dt>{group.title.replace("+", "and").toLowerCase().replace(/^./, (first) => first.toUpperCase())}</dt>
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
