import { connection, type NextRequest } from "next/server";

import { tasksService } from "@/features/tasks/server";
import { handle, json } from "@/lib/http";

type Ctx = RouteContext<"/api/tasks/[id]">;

export async function GET(_request: NextRequest, ctx: Ctx) {
  await connection(); // always query the DB at request time
  return handle(async () => json(tasksService.get((await ctx.params).id)));
}

export async function PATCH(request: NextRequest, ctx: Ctx) {
  return handle(async () => {
    const { id } = await ctx.params;
    return json(tasksService.update(id, await request.json()));
  });
}

export async function DELETE(_request: NextRequest, ctx: Ctx) {
  return handle(async () => json(tasksService.delete((await ctx.params).id)));
}
