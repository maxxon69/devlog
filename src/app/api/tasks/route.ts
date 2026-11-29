import { connection, type NextRequest } from "next/server";

import { tasksService } from "@/features/tasks/server";
import { handle, json } from "@/lib/http";

export async function GET(request: NextRequest) {
  await connection(); // always query the DB at request time
  return handle(() => json(tasksService.list(Object.fromEntries(request.nextUrl.searchParams))));
}

export async function POST(request: NextRequest) {
  return handle(async () => json(tasksService.create(await request.json()), 201));
}
