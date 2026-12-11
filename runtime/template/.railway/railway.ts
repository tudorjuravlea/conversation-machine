// railway.ts — this app's Railway service settings, as Railway's infrastructure-as-code file (docs/components/deploy.md;
// it replaces railway.json, which Railway stops reading on 2027-01-01). Railway never reads it during a deploy: run
// `railway config plan`, then `railway config apply`, from the app folder linked to the project. The service's name
// comes from the environment at apply time, so the file is the same for every generated app:
//   CM_RAILWAY_SERVICE  the service's name, required; also this file's partial, so it manages only that service. With
//                       no name the file refuses to evaluate: a default would make `apply` create a second, empty
//                       service instead of configuring the one that runs (D-302)
// The project is the one the folder is linked to. Variables stay unmanaged: secrets are set with
// `railway variable set --stdin` and never written here. The region and the replica count are not managed here
// (`railway config plan` showed no change for any region key, D-302): keep one replica, since the cost and abuse limits
// are counted in memory per process (lib/limits.ts), and choose the region with `railway scale`.
import { defineRailway, project, service } from 'railway/iac';

const name = process.env.CM_RAILWAY_SERVICE?.trim();
if (!name) throw new Error('Set CM_RAILWAY_SERVICE to the service name, for example: CM_RAILWAY_SERVICE=<service> railway config plan');

export const partial = name;

export default defineRailway((ctx) => {
  const bot = service(name, {
    build: { buildCommand: 'npm ci && npm run build' },
    start: 'npm run start',
    healthcheck: '/api/health',
    healthcheckTimeout: 120,
    deploy: { restartPolicyType: 'ON_FAILURE', restartPolicyMaxRetries: 3 },
  });
  return project(ctx.projectName ?? name, { variables: { managed: false }, resources: [bot] });
});
