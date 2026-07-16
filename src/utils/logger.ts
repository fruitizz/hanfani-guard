import pc from "picocolors";

export const symbols = {
  pass: pc.green("✓"),
  fail: pc.red("✗"),
  warn: pc.yellow("!"),
  skip: pc.dim("–"),
  info: pc.blue("i"),
  arrow: pc.dim("→"),
  bullet: pc.dim("•"),
};

export const log = {
  raw: (msg = "") => process.stdout.write(msg + "\n"),
  info: (msg: string) => process.stdout.write(`${symbols.info} ${msg}\n`),
  success: (msg: string) => process.stdout.write(`${symbols.pass} ${msg}\n`),
  warn: (msg: string) => process.stdout.write(`${symbols.warn} ${pc.yellow(msg)}\n`),
  error: (msg: string) => process.stderr.write(`${symbols.fail} ${pc.red(msg)}\n`),
  dim: (msg: string) => process.stdout.write(pc.dim(msg) + "\n"),
  title: (msg: string) => process.stdout.write("\n" + pc.bold(msg) + "\n"),
};

export { pc };
