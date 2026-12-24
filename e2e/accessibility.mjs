import AxeBuilder from "@axe-core/playwright";

const GRAVE = ["serious", "critical"];

/** 340 What axe calls serious or critical on the page now, one line per element. */
export async function faults(page, rules) {
  // Legacy mode spares a blank page a run, which the page, without frames, has no need of.
  const axe = new AxeBuilder({ page }).setLegacyMode(true).options({ resultTypes: ["violations"] });
  if (rules) axe.withRules(rules);
  const { violations } = await axe.analyze();
  return violations
    .filter(({ impact }) => GRAVE.includes(impact))
    .flatMap(({ id, nodes }) =>
      nodes.map((node) => {
        const said = [...node.any, ...node.all, ...node.none].map(({ message }) => message).join("; ");
        return `${id}: ${node.target.join(" ")}: ${said}`;
      }),
    );
}
