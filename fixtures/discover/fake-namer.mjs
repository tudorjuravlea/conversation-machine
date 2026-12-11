// fake-namer.mjs — the cluster-naming provider every discovery test uses (PLAN step 55; SPEC 31.8 step 3). It never
// opens a socket and never calls a model: it answers from the request alone.
//
//   CM_FAKE_NAMER_LOG   a file; each request is appended to it as one JSON line, so a test sees every call (and that
//                       there was none).
export async function nameCluster(request) {
  if (process.env.CM_FAKE_NAMER_LOG) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(process.env.CM_FAKE_NAMER_LOG, JSON.stringify(request) + '\n');
  }
  return { name: `Fake name ${request.turns.length}`, description: `Fake description of ${request.turns[0]}` };
}
