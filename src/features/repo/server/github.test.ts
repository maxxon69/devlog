import { describe, expect, it } from "vitest";

import { fetchSnapshot } from "./github";

type Route = { status?: number; json?: unknown; text?: string; headers?: Record<string, string> };

function fakeFetch(routes: Record<string, Route>) {
  const calls: string[] = [];
  const impl = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    const route = routes[url];
    if (!route) return new Response("not found", { status: 404 });
    const body = route.json !== undefined ? JSON.stringify(route.json) : (route.text ?? "");
    return new Response(body, { status: route.status ?? 200, headers: route.headers });
  }) as typeof fetch;
  return { impl, calls };
}

const API = "https://api.github.com/repos/acme/reelcraft";
const RAW = "https://raw.githubusercontent.com/acme/reelcraft/sha123";

const happy = {
  [API]: { json: { private: false, default_branch: "main" } },
  [`${API}/commits/main`]: { json: { sha: "sha123" } },
  [`${API}/git/trees/sha123?recursive=1`]: {
    json: {
      truncated: false,
      tree: [
        { path: "src", type: "tree" },
        { path: "src/render/ffmpeg.ts", type: "blob", size: 20 },
        { path: "README.md", type: "blob", size: 12 },
        { path: "package-lock.json", type: "blob", size: 90_000 },
        { path: "docs/fake.txt", type: "blob", size: 5 },
      ],
    },
  },
  [`${RAW}/src/render/ffmpeg.ts`]: { text: "const w = 1920;\n" },
  [`${RAW}/README.md`]: { text: "# reelcraft\n" },
  [`${RAW}/docs/fake.txt`]: { text: "ab\u0000cd" },
};

describe("fetchSnapshot", () => {
  it("downloads indexed files at the branch head SHA and skips the rest", async () => {
    const { impl, calls } = fakeFetch(happy);
    const snap = await fetchSnapshot({ owner: "acme", name: "reelcraft" }, { fetch: impl });

    expect(snap).toMatchObject({ branch: "main", sha: "sha123" });
    expect([...snap.files.keys()].sort()).toEqual(["README.md", "src/render/ffmpeg.ts"]);
    expect(snap.tree.find((e) => e.path === "package-lock.json")?.skipped).toBe("lock_file");
    expect(snap.tree.find((e) => e.path === "docs/fake.txt")?.skipped).toBe("binary");
    expect(calls).not.toContain(`${RAW}/package-lock.json`);
  });

  it("rejects private repos", async () => {
    const { impl } = fakeFetch({ ...happy, [API]: { json: { private: true, default_branch: "main" } } });
    await expect(fetchSnapshot({ owner: "acme", name: "reelcraft" }, { fetch: impl })).rejects.toThrow("public");
  });

  it("explains a missing repo or branch", async () => {
    const { impl } = fakeFetch(happy);
    await expect(fetchSnapshot({ owner: "acme", name: "reelcraft", branch: "nope" }, { fetch: impl })).rejects.toThrow(
      "not found",
    );
  });

  it("explains the rate limit and suggests GITHUB_TOKEN", async () => {
    const { impl } = fakeFetch({
      [API]: { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1767225600" } },
    });
    await expect(fetchSnapshot({ owner: "acme", name: "reelcraft" }, { fetch: impl })).rejects.toThrow("GITHUB_TOKEN");
  });

  it("rejects a truncated tree", async () => {
    const { impl } = fakeFetch({
      ...happy,
      [`${API}/git/trees/sha123?recursive=1`]: { json: { truncated: true, tree: [] } },
    });
    await expect(fetchSnapshot({ owner: "acme", name: "reelcraft" }, { fetch: impl })).rejects.toThrow("truncated");
  });

  it("sends the token when given", async () => {
    let auth: string | null = null;
    const { impl } = fakeFetch(happy);
    const spy = (async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input) === API) auth = new Headers(init?.headers).get("authorization");
      return impl(input, init);
    }) as typeof fetch;
    await fetchSnapshot({ owner: "acme", name: "reelcraft" }, { fetch: spy, token: "t0k" });
    expect(auth).toBe("Bearer t0k");
  });
});

describe("fetchSnapshot timeout", () => {
  it("fails with a clear message when GitHub hangs", async () => {
    const hanging = ((_: unknown, init?: RequestInit) =>
      new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))) as typeof fetch;
    await expect(
      fetchSnapshot({ owner: "acme", name: "reelcraft" }, { fetch: hanging, timeoutMs: 50 }),
    ).rejects.toThrow("did not respond within");
  });
});
