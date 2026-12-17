import { raid } from "../server/raid.mjs";
import { valen } from "../server/valen.mjs";
import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

const worker = {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    const path = new URL(request.url).pathname;
    if (path === "/api/raid") {
      return raid(request, env).catch(() => Response.json({error:"unavailable"}, {status:503,headers:{"Cache-Control":"no-store"}}));
    }
    if (path === "/api/health") {
      const headers = {"Cache-Control":"no-store"};
      return env.DB.prepare("SELECT 1 FROM rift_hits LIMIT 1").all()
        .then(() => Response.json({status:"ready",raid:true},{headers}))
        .catch(() => Response.json({status:"degraded",raid:false},{status:503,headers}));
    }
    if (path === "/api/coop/valen" || path.startsWith("/api/coop/valen/")) {
      return valen(request, env).catch(() => Response.json({error:"Caçada temporariamente indisponível."}, {status:503,headers:{"Cache-Control":"no-store"}}));
    }
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    return runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx));
  },
};

export default worker;
