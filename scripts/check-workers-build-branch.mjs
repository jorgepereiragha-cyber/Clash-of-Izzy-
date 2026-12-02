// Workers Builds invokes this hook through Wrangler before an upload. Main
// uses the protected GitHub Actions promotion, which supplies audited flags.
const branch = process.env.WORKERS_CI_BRANCH?.trim();
if (process.env.WORKERS_CI === "1" && (!branch || branch === "main" || branch === "refs/heads/main")) {
  console.error("Use o workflow protegido eldoria-4x-code-only-promotion.yml para publicar o Worker de produção.");
  process.exitCode = 1;
}
