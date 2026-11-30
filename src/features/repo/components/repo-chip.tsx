"use client";

import { ChevronDownIcon, ExternalLinkIcon, GitBranchIcon, Loader2Icon, RefreshCwIcon, UnlinkIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { RelativeTime } from "@/components/common/relative-time";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { useConnectRepo, useDisconnectRepo, useLinkedRepo, useResyncRepo } from "../client/hooks";
import { DEMO_REPO_URL } from "../schemas";

/** Header chip: Connect repo, or the linked repo with Resync / Open / Disconnect. */
export function RepoChip() {
  const { data: repo, isLoading } = useLinkedRepo();
  const [open, setOpen] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const resync = useResyncRepo();
  const disconnect = useDisconnectRepo();

  if (isLoading) return null;

  return (
    <>
      {repo ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="font-mono text-xs" disabled={resync.isPending}>
              {resync.isPending ? <Loader2Icon className="animate-spin" /> : <GitBranchIcon />}
              {repo.owner}/{repo.name} @ {repo.branch} · {repo.sha.slice(0, 7)}
              <ChevronDownIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <div className="px-2 py-1.5 text-xs text-muted-foreground">
              {repo.indexedFileCount} of {repo.fileCount} files indexed · synced <RelativeTime date={repo.syncedAt} />
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() =>
                resync.mutate(undefined, {
                  onSuccess: (r) => toast.success(`Synced at ${r.sha.slice(0, 7)}`),
                  onError: (e) => toast.error(e.message),
                })
              }
            >
              <RefreshCwIcon /> Resync
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={`https://github.com/${repo.owner}/${repo.name}/tree/${repo.sha}`} target="_blank" rel="noreferrer">
                <ExternalLinkIcon /> Open on GitHub
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setOpen(true)}>
              <GitBranchIcon /> Link another repo…
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => setConfirmDisconnect(true)}
            >
              <UnlinkIcon /> Disconnect
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <GitBranchIcon /> Connect repo
        </Button>
      )}
      <ConnectRepoDialog open={open} onOpenChange={setOpen} />
      <ConfirmDialog
        open={confirmDisconnect}
        onOpenChange={setConfirmDisconnect}
        title="Disconnect the repo?"
        description="The code snapshot and all code briefs will be deleted. Tasks stay as they are."
        confirmLabel="Disconnect"
        destructive
        onConfirm={() => {
          setConfirmDisconnect(false);
          disconnect.mutate(undefined, {
            onSuccess: () => toast.success("Repo disconnected"),
            onError: (e) => toast.error(`Could not disconnect: ${e.message}`),
          });
        }}
      />
    </>
  );
}

function ConnectRepoDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [url, setUrl] = useState("");
  const [branch, setBranch] = useState("");
  const connect = useConnectRepo();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    connect.mutate(
      { url, branch: branch || undefined },
      {
        onSuccess: (repo) => {
          toast.success(`Linked ${repo.owner}/${repo.name} · ${repo.indexedFileCount} files`);
          onOpenChange(false);
        },
      },
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) connect.reset();
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Link a GitHub repository</DialogTitle>
            <DialogDescription>
              Public repos only. Agents get read-only access to a snapshot of the code at the current commit.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="repo-url">Repository URL</Label>
            <Input
              id="repo-url"
              autoFocus
              placeholder="https://github.com/owner/repo"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              aria-invalid={connect.isError}
            />
            {connect.isError && <p className="text-xs text-destructive">{connect.error.message}</p>}
            <p className="text-xs text-muted-foreground">
              No repo handy? Try the demo:{" "}
              <button
                type="button"
                className="font-mono text-primary hover:underline"
                onClick={() => {
                  setUrl(DEMO_REPO_URL);
                  setBranch("");
                }}
              >
                maxxon69/reelcraft
              </button>{" "}
              (a vertical micro-drama generator with planted cases for Code Scout)
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="repo-branch">Branch (optional)</Label>
            <Input id="repo-branch" placeholder="default branch" value={branch} onChange={(e) => setBranch(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!url.trim() || connect.isPending}>
              {connect.isPending && <Loader2Icon className="animate-spin" />}
              {connect.isPending ? "Downloading files…" : "Link"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
