import cfonts from "cfonts";
import pc from "picocolors";

const { render } = cfonts;

/** Whether we should render the big ASCII banner (skip in pipes / CI / NO_COLOR). */
function isFancy(): boolean {
  return Boolean(process.stdout.isTTY) && !process.env.NO_COLOR && !process.env.CI;
}

/**
 * Print the big block-letter banner used on the entry commands.
 * Falls back to a plain, single-line title when not attached to a TTY so
 * piped/CI output stays clean.
 */
export function banner(version: string): void {
  if (!isFancy()) {
    process.stdout.write(pc.bold("HANFANI GUARD") + pc.dim(` v${version}\n\n`));
    return;
  }

  const out = render("HANFANI", {
    font: "block",
    align: "left",
    colors: ["#7c93ff", "#c471ff"],
    gradient: ["#7c93ff", "#c471ff"],
    transitionGradient: true,
    space: false,
    env: "node",
  });

  if (out && out.string) {
    process.stdout.write("\n" + out.string + "\n");
  } else {
    process.stdout.write("\n" + pc.bold("HANFANI GUARD") + "\n");
  }

  process.stdout.write(
    pc.dim("  Deterministic AI governance") + pc.dim(` · v${version}\n\n`),
  );
}
