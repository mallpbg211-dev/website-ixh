
export interface Env {
  DB: D1Database;
}

export default {
  async fetch(_request: Request, env: Env): Promise<Response> {
    try {
      await env.DB.prepare("SELECT 1 AS ok").first();

      return Response.json({
        ok: true,
        service: "ixh-hub-api",
        database: "connected"
      });
    } catch {
      return Response.json(
        {
          ok: false,
          service: "ixh-hub-api",
          database: "unavailable"
        },
        { status: 503 }
      );
    }
  }
};
  
