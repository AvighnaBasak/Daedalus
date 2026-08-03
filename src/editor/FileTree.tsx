import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  File as FileIcon,
  FileCode,
  FileJson,
  FileText,
  FileTerminal,
  Image as ImageIcon,
  Folder,
  FolderOpen,
  FilePlus,
  FolderPlus,
  RotateCw,
  Pencil,
  Trash2,
  Scissors,
  Copy,
  ClipboardPaste,
  TerminalSquare,
  FolderSearch,
} from "lucide-react";
import {
  listDir,
  createFile,
  createDir,
  renamePath,
  deletePath,
  copyPath,
  revealInFileManager,
  type DirEntry,
} from "@/lib/files";
import { gitStatus, type FileChange } from "@/lib/git";
import { isTauri } from "@/lib/tauri";
import { cn } from "@/lib/cn";

/* ---------- file-type icon + color (VS Code-style) ---------- */

const EXT_COLOR: Record<string, string> = {
  ts: "#3178c6", tsx: "#3178c6", mts: "#3178c6", cts: "#3178c6",
  js: "#e8d44d", jsx: "#e8d44d", mjs: "#e8d44d", cjs: "#e8d44d",
  json: "#cbcb41", jsonc: "#cbcb41",
  html: "#e37933", htm: "#e37933", vue: "#41b883", svelte: "#ff3e00",
  css: "#42a5f5", scss: "#f06292", less: "#42a5f5",
  md: "#519aba", mdx: "#519aba", txt: "#8a8a8a",
  rs: "#ce422b", py: "#3572a5", go: "#00add8", java: "#b07219",
  c: "#659ad2", h: "#659ad2", cpp: "#659ad2", hpp: "#659ad2", cs: "#178600",
  rb: "#cc342d", php: "#7377ad", swift: "#f05138", kt: "#7f52ff",
  sh: "#89e051", bash: "#89e051", ps1: "#012456",
  yml: "#a074c4", yaml: "#a074c4", toml: "#9c8862", ini: "#8a8a8a",
  sql: "#dad8d8", graphql: "#e10098",
  png: "#a074c4", jpg: "#a074c4", jpeg: "#a074c4", gif: "#a074c4",
  svg: "#ffb13b", ico: "#a074c4", webp: "#a074c4",
  lock: "#8a8a8a", env: "#edd53e",
};

function extOf(name: string): string {
  const lower = name.toLowerCase();
  if (lower.startsWith(".env")) return "env";
  return lower.includes(".") ? lower.split(".").pop()! : "";
}

function FileGlyph({ name }: { name: string }) {
  const ext = extOf(name);
  const color = EXT_COLOR[ext] ?? "#8a8a8a";
  const props = { size: 13, className: "shrink-0", style: { color } };
  if (ext === "json" || ext === "jsonc") return <FileJson {...props} />;
  if (["md", "mdx", "txt"].includes(ext)) return <FileText {...props} />;
  if (["png", "jpg", "jpeg", "gif", "svg", "ico", "webp"].includes(ext)) return <ImageIcon {...props} />;
  if (["sh", "bash", "ps1"].includes(ext)) return <FileTerminal {...props} />;
  if (
    ["ts", "tsx", "js", "jsx", "mjs", "cjs", "html", "htm", "vue", "svelte", "css", "scss", "less",
     "rs", "py", "go", "java", "c", "h", "cpp", "hpp", "cs", "rb", "php", "swift", "kt", "sql", "graphql",
    ].includes(ext)
  )
    return <FileCode {...props} />;
  return <FileIcon {...props} />;
}

/* ---------- git decorations (VS Code-style U / M / A / D letters) ---------- */

const GIT_LETTER: Record<string, string> = {
  untracked: "U", added: "A", modified: "M", deleted: "D", renamed: "R",
};
const GIT_COLOR: Record<string, string> = {
  untracked: "#73c991", added: "#73c991", modified: "#e2c08d",
  deleted: "#f14c4c", renamed: "#569cd6",
};

const norm = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

interface CtxMenu {
  x: number;
  y: number;
  entry: DirEntry | null; // null = tree background (root scope)
}

interface Editing {
  kind: "create-file" | "create-dir" | "rename";
  /** Directory the input lives in (create) or the entry being renamed. */
  dir: string;
  entry?: DirEntry;
}

interface Clipboard {
  paths: string[];
  mode: "cut" | "copy";
}

export function FileTree({
  rootPath,
  activePath,
  onOpen,
  onDeleted,
}: {
  rootPath: string;
  activePath?: string;
  onOpen: (entry: DirEntry) => void;
  onDeleted?: (path: string) => void;
}) {
  const [roots, setRoots] = useState<DirEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [children, setChildren] = useState<Record<string, DirEntry[]>>({});
  const [gitMap, setGitMap] = useState<Record<string, string>>({});
  const [menu, setMenu] = useState<CtxMenu | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [opError, setOpError] = useState<string | null>(null);

  // multi-select + clipboard + drag/drop
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<Clipboard | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null); // folder path, or "" for root
  const [pendingDelete, setPendingDelete] = useState<string[] | null>(null);
  const dragPathsRef = useRef<string[]>([]);

  const sep = rootPath.includes("\\") ? "\\" : "/";
  const parentOf = (p: string) => p.slice(0, p.lastIndexOf(sep));

  const loadDir = useCallback(
    async (dirPath: string) => {
      try {
        const kids = await listDir(dirPath);
        if (norm(dirPath) === norm(rootPath)) setRoots(kids);
        else setChildren((prev) => ({ ...prev, [dirPath]: kids }));
      } catch {
        /* unreadable dir */
      }
    },
    [rootPath],
  );

  const loadRoot = useCallback(() => {
    setError(null);
    listDir(rootPath)
      .then(setRoots)
      .catch((e) => setError(String(e)));
  }, [rootPath]);

  // Live git status → U/M/A/D decorations, refreshed on a light poll.
  const refreshGit = useCallback(async () => {
    if (!isTauri()) return;
    try {
      const changes: FileChange[] = await gitStatus(rootPath);
      const map: Record<string, string> = {};
      const rootN = norm(rootPath);
      for (const c of changes) {
        const full = `${rootN}/${norm(c.path)}`;
        map[full] = c.status;
        // Propagate a "contains changes" mark up the folder chain.
        let dir = full;
        while (dir.includes("/") && dir.length > rootN.length) {
          dir = dir.slice(0, dir.lastIndexOf("/"));
          if (dir.length <= rootN.length) break;
          if (!map[dir]) map[dir] = "dir-dirty";
        }
      }
      setGitMap(map);
    } catch {
      setGitMap({}); // not a git repo — no decorations
    }
  }, [rootPath]);

  useEffect(() => {
    loadRoot();
    setExpanded(new Set());
    setChildren({});
    setSelected(new Set());
    setAnchor(null);
    void refreshGit();
    const t = setInterval(refreshGit, 5000);
    return () => clearInterval(t);
  }, [loadRoot, refreshGit]);

  // Close the context menu on any outside click / Escape.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const toggle = useCallback(
    async (entry: DirEntry) => {
      setExpanded((prev) => {
        const next = new Set(prev);
        if (next.has(entry.path)) next.delete(entry.path);
        else next.add(entry.path);
        return next;
      });
      if (!children[entry.path]) await loadDir(entry.path);
    },
    [children, loadDir],
  );

  /* ---------- visible order + lookup (for range-select and actions) ---------- */

  const visibleOrder = useMemo(() => {
    const order: string[] = [];
    const walk = (entries: DirEntry[]) => {
      for (const e of entries) {
        order.push(e.path);
        if (e.is_dir && expanded.has(e.path) && children[e.path]) walk(children[e.path]);
      }
    };
    walk(roots);
    return order;
  }, [roots, children, expanded]);

  const entryMap = useMemo(() => {
    const m = new Map<string, DirEntry>();
    const walk = (entries: DirEntry[]) => {
      for (const e of entries) {
        m.set(e.path, e);
        if (e.is_dir && children[e.path]) walk(children[e.path]);
      }
    };
    walk(roots);
    return m;
  }, [roots, children]);

  /* ---------- selection ---------- */

  const selectOnly = (path: string) => {
    setSelected(new Set([path]));
    setAnchor(path);
  };

  const onRowClick = (entry: DirEntry, e: React.MouseEvent) => {
    if (e.shiftKey && anchor) {
      const a = visibleOrder.indexOf(anchor);
      const b = visibleOrder.indexOf(entry.path);
      if (a !== -1 && b !== -1) {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        setSelected(new Set(visibleOrder.slice(lo, hi + 1)));
      }
      return;
    }
    if (e.metaKey || e.ctrlKey) {
      setSelected((prev) => {
        const n = new Set(prev);
        if (n.has(entry.path)) n.delete(entry.path);
        else n.add(entry.path);
        return n;
      });
      setAnchor(entry.path);
      return;
    }
    selectOnly(entry.path);
    if (entry.is_dir) void toggle(entry);
    else onOpen(entry);
  };

  /* ---------- drag & drop (move / rearrange) ---------- */

  const onDragStart = (entry: DirEntry, e: React.DragEvent) => {
    let paths: string[];
    if (selected.has(entry.path) && selected.size > 1) {
      paths = [...selected];
    } else {
      paths = [entry.path];
      selectOnly(entry.path);
    }
    dragPathsRef.current = paths;
    e.dataTransfer.effectAllowed = "move";
    try {
      e.dataTransfer.setData("text/plain", paths.join("\n"));
    } catch {
      /* some webviews restrict setData; the ref is the source of truth */
    }
  };

  const moveInto = useCallback(
    async (targetDir: string) => {
      const paths = dragPathsRef.current;
      dragPathsRef.current = [];
      setDragOver(null);
      if (!paths.length) return;
      const affected = new Set<string>();
      const tN = norm(targetDir);
      for (const src of paths) {
        const srcParent = parentOf(src);
        if (norm(srcParent) === tN) continue; // already in this dir
        // never move a folder into itself or its own subtree
        if (tN === norm(src) || tN.startsWith(norm(src) + "/")) continue;
        const name = src.split(/[\\/]/).pop()!;
        const dest = `${targetDir}${sep}${name}`;
        try {
          await renamePath(src, dest);
          affected.add(srcParent);
          onDeleted?.(src); // old path is gone — close any stale tab under it
        } catch (err) {
          setOpError(String(err));
        }
      }
      // Make sure the destination is expanded and everything reloads.
      if (tN !== norm(rootPath)) setExpanded((prev) => new Set(prev).add(targetDir));
      affected.add(targetDir);
      for (const dir of affected) {
        if (norm(dir) === norm(rootPath)) loadRoot();
        else await loadDir(dir);
      }
      setSelected(new Set());
      void refreshGit();
    },
    [rootPath, sep, loadDir, loadRoot, onDeleted, refreshGit],
  );

  /* ---------- file operations ---------- */

  const startCreate = (kind: "create-file" | "create-dir", scope: DirEntry | null) => {
    const dir = scope
      ? scope.is_dir
        ? scope.path
        : parentOf(scope.path)
      : rootPath;
    if (norm(dir) !== norm(rootPath) && !expanded.has(dir)) {
      setExpanded((prev) => new Set(prev).add(dir));
      void loadDir(dir);
    }
    setOpError(null);
    setEditing({ kind, dir });
    setMenu(null);
  };

  const submitEdit = async (name: string) => {
    if (!editing || !name.trim()) {
      setEditing(null);
      return;
    }
    const clean = name.trim();
    setOpError(null);
    try {
      if (editing.kind === "rename" && editing.entry) {
        const parent = parentOf(editing.entry.path);
        await renamePath(editing.entry.path, `${parent}${sep}${clean}`);
        await loadDir(parent === "" ? rootPath : parent);
        if (norm(parent) === norm(rootPath)) loadRoot();
      } else {
        const target = `${editing.dir}${sep}${clean}`;
        if (editing.kind === "create-file") await createFile(target);
        else await createDir(target);
        await loadDir(editing.dir);
      }
      void refreshGit();
      setEditing(null);
    } catch (e) {
      setOpError(String(e));
    }
  };

  const doDeleteMany = async (paths: string[]) => {
    setPendingDelete(null);
    setMenu(null);
    setOpError(null);
    const parents = new Set<string>();
    for (const p of paths) {
      try {
        await deletePath(p);
        parents.add(parentOf(p));
        onDeleted?.(p);
      } catch (e) {
        setOpError(String(e));
      }
    }
    for (const dir of parents) {
      if (norm(dir) === norm(rootPath)) loadRoot();
      else await loadDir(dir);
    }
    setSelected(new Set());
    void refreshGit();
  };

  /* ---------- clipboard (cut / copy / paste) ---------- */

  // Which paths a menu action targets: the multi-selection if the clicked row is
  // part of it, otherwise just the clicked row.
  const menuTargets = (entry: DirEntry | null): string[] => {
    if (!entry) return [];
    return selected.has(entry.path) && selected.size > 1 ? [...selected] : [entry.path];
  };

  const paste = async (entry: DirEntry | null) => {
    setMenu(null);
    if (!clipboard) return;
    const targetDir = entry ? (entry.is_dir ? entry.path : parentOf(entry.path)) : rootPath;
    const tN = norm(targetDir);
    setOpError(null);
    for (const src of clipboard.paths) {
      if (tN === norm(src) || tN.startsWith(norm(src) + "/")) continue;
      const name = src.split(/[\\/]/).pop()!;
      const dest = `${targetDir}${sep}${name}`;
      try {
        if (clipboard.mode === "copy") await copyPath(src, dest);
        else {
          if (norm(parentOf(src)) === tN) continue;
          await renamePath(src, dest);
          onDeleted?.(src);
        }
      } catch (e) {
        setOpError(String(e));
      }
    }
    if (tN !== norm(rootPath)) setExpanded((prev) => new Set(prev).add(targetDir));
    if (norm(targetDir) === norm(rootPath)) loadRoot();
    else await loadDir(targetDir);
    if (clipboard.mode === "cut") setClipboard(null);
    void refreshGit();
  };

  const copyToOsClipboard = async (text: string) => {
    setMenu(null);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* clipboard blocked */
    }
  };

  const relativePath = (p: string) =>
    norm(p).startsWith(norm(rootPath) + "/")
      ? p.slice(rootPath.length).replace(/^[\\/]/, "")
      : (p.split(/[\\/]/).pop() ?? p);

  const openInTerminal = (entry: DirEntry | null) => {
    setMenu(null);
    const dir = entry ? (entry.is_dir ? entry.path : parentOf(entry.path)) : rootPath;
    window.dispatchEvent(new CustomEvent("daedalus:open-terminal-at", { detail: dir }));
  };

  /* ---------- rendering ---------- */

  const renderInput = (depth: number, isDir: boolean) => (
    <div className="flex items-center gap-1.5 py-[2px] pr-2" style={{ paddingLeft: `${8 + depth * 12 + 16}px` }}>
      {isDir ? (
        <Folder size={13} className="shrink-0" style={{ color: "#c09553" }} />
      ) : (
        <FileIcon size={13} className="shrink-0 text-text-muted" />
      )}
      <input
        autoFocus
        spellCheck={false}
        defaultValue={editing?.kind === "rename" ? editing.entry?.name : ""}
        onKeyDown={(e) => {
          if (e.key === "Enter") void submitEdit(e.currentTarget.value);
          if (e.key === "Escape") setEditing(null);
        }}
        onBlur={(e) => void submitEdit(e.currentTarget.value)}
        className="min-w-0 flex-1 rounded-[2px] border border-accent bg-bg px-1 py-px text-[12px] text-text outline-none"
      />
    </div>
  );

  const renderNodes = (entries: DirEntry[], depth: number) =>
    entries.map((entry) => {
      const isRenaming = editing?.kind === "rename" && editing.entry?.path === entry.path;
      const git = gitMap[norm(entry.path)];
      const cut = clipboard?.mode === "cut" && clipboard.paths.includes(entry.path);
      return (
        <div key={entry.path}>
          {isRenaming ? (
            renderInput(depth - 1 >= 0 ? depth : 0, entry.is_dir)
          ) : (
            <Row
              entry={entry}
              depth={depth}
              expanded={expanded.has(entry.path)}
              active={entry.path === activePath}
              selected={selected.has(entry.path)}
              cut={cut}
              dropTarget={entry.is_dir && dragOver === entry.path}
              git={git}
              onClick={(e) => onRowClick(entry, e)}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!selected.has(entry.path)) selectOnly(entry.path);
                setMenu({ x: e.clientX, y: e.clientY, entry });
              }}
              onDragStart={(e) => onDragStart(entry, e)}
              onDragOver={
                entry.is_dir
                  ? (e) => {
                      // Stop the bubble so the root container's handler doesn't
                      // steal this folder as the highlighted drop target.
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = "move";
                      if (dragOver !== entry.path) setDragOver(entry.path);
                    }
                  : undefined
              }
              onDragLeave={
                entry.is_dir ? () => setDragOver((d) => (d === entry.path ? null : d)) : undefined
              }
              onDrop={
                entry.is_dir
                  ? (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      void moveInto(entry.path);
                    }
                  : undefined
              }
            />
          )}
          {entry.is_dir && expanded.has(entry.path) && (
            <div>
              {editing && editing.kind !== "rename" && norm(editing.dir) === norm(entry.path) &&
                renderInput(depth + 1, editing.kind === "create-dir")}
              {children[entry.path] && renderNodes(children[entry.path], depth + 1)}
            </div>
          )}
        </div>
      );
    });

  const hasClip = !!clipboard;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-border px-2">
        <span className="mono-label truncate">Files</span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => startCreate("create-file", entryMap.get([...selected][0] ?? "") ?? null)}
            className="text-text-disabled hover:text-text"
            title="New file"
            aria-label="New file"
          >
            <FilePlus size={12} />
          </button>
          <button
            onClick={() => startCreate("create-dir", entryMap.get([...selected][0] ?? "") ?? null)}
            className="text-text-disabled hover:text-text"
            title="New folder"
            aria-label="New folder"
          >
            <FolderPlus size={12} />
          </button>
          <button
            onClick={() => {
              loadRoot();
              void refreshGit();
              // Re-list every expanded dir so the whole visible tree is fresh.
              expanded.forEach((dir) => void loadDir(dir));
            }}
            className="text-text-disabled hover:text-text"
            title="Refresh"
            aria-label="Refresh files"
          >
            <RotateCw size={12} />
          </button>
        </div>
      </div>
      {opError && (
        <p className="border-b border-border bg-accent-dim px-2 py-1 text-[10px] text-accent-hover">{opError}</p>
      )}
      {pendingDelete && (
        <div className="flex items-center gap-2 border-b border-border bg-accent-dim px-2 py-1.5 text-[11px] text-accent-hover">
          <span className="flex-1 truncate">
            Delete {pendingDelete.length} item{pendingDelete.length === 1 ? "" : "s"}? This cannot be undone.
          </span>
          <button
            onClick={() => void doDeleteMany(pendingDelete)}
            className="rounded-[var(--r-1)] bg-accent px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-accent-hover"
          >
            Delete
          </button>
          <button onClick={() => setPendingDelete(null)} className="text-text-muted hover:text-text">
            Cancel
          </button>
        </div>
      )}
      <div
        className={cn(
          "min-h-0 flex-1 overflow-auto py-1",
          dragOver === "" && "bg-overlay/40 ring-1 ring-inset ring-border-strong",
        )}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenu({ x: e.clientX, y: e.clientY, entry: null });
        }}
        onDragOver={(e) => {
          // Dropping on empty space (or the root scroll area) moves items to root.
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          if (dragOver !== "") setDragOver("");
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragOver((d) => (d === "" ? null : d));
        }}
        onDrop={(e) => {
          e.preventDefault();
          void moveInto(rootPath);
        }}
        onKeyDown={(e) => {
          if (editing) return;
          if (e.key === "Delete" && selected.size > 0) {
            e.preventDefault();
            setPendingDelete([...selected]);
          } else if (e.key === "F2" && selected.size === 1) {
            const entry = entryMap.get([...selected][0]);
            if (entry) {
              setOpError(null);
              setEditing({ kind: "rename", dir: entry.path, entry });
            }
          } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "c" && selected.size > 0) {
            setClipboard({ paths: [...selected], mode: "copy" });
          } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "x" && selected.size > 0) {
            setClipboard({ paths: [...selected], mode: "cut" });
          } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v" && clipboard) {
            const entry = selected.size === 1 ? entryMap.get([...selected][0]) ?? null : null;
            void paste(entry);
          }
        }}
        tabIndex={0}
      >
        {editing && editing.kind !== "rename" && norm(editing.dir) === norm(rootPath) &&
          renderInput(0, editing.kind === "create-dir")}
        {error ? <p className="px-3 py-2 text-[11px] text-text-muted">{error}</p> : renderNodes(roots, 0)}
      </div>

      {menu && (
        <div
          className="elev-2 fixed z-[100] w-52 rounded-[var(--r-2)] border border-border-strong bg-overlay py-1"
          style={{
            left: Math.min(menu.x, window.innerWidth - 220),
            top: Math.min(menu.y, window.innerHeight - 340),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <MenuItem icon={<FilePlus size={12} />} onClick={() => startCreate("create-file", menu.entry)}>
            New file
          </MenuItem>
          <MenuItem icon={<FolderPlus size={12} />} onClick={() => startCreate("create-dir", menu.entry)}>
            New folder
          </MenuItem>

          <Divider />
          <MenuItem icon={<TerminalSquare size={12} />} onClick={() => openInTerminal(menu.entry)}>
            Open in integrated terminal
          </MenuItem>
          {menu.entry && (
            <MenuItem
              icon={<FolderSearch size={12} />}
              onClick={() => {
                setMenu(null);
                void revealInFileManager(menu.entry!.path);
              }}
            >
              Reveal in file explorer
            </MenuItem>
          )}

          {menu.entry && (
            <>
              <Divider />
              <MenuItem
                icon={<Scissors size={12} />}
                shortcut="Ctrl+X"
                onClick={() => {
                  setClipboard({ paths: menuTargets(menu.entry), mode: "cut" });
                  setMenu(null);
                }}
              >
                Cut
              </MenuItem>
              <MenuItem
                icon={<Copy size={12} />}
                shortcut="Ctrl+C"
                onClick={() => {
                  setClipboard({ paths: menuTargets(menu.entry), mode: "copy" });
                  setMenu(null);
                }}
              >
                Copy
              </MenuItem>
            </>
          )}
          {hasClip && (
            <MenuItem icon={<ClipboardPaste size={12} />} shortcut="Ctrl+V" onClick={() => void paste(menu.entry)}>
              Paste
            </MenuItem>
          )}

          {menu.entry && (
            <>
              <Divider />
              <MenuItem icon={<Copy size={12} />} onClick={() => void copyToOsClipboard(menu.entry!.path)}>
                Copy path
              </MenuItem>
              <MenuItem icon={<Copy size={12} />} onClick={() => void copyToOsClipboard(relativePath(menu.entry!.path))}>
                Copy relative path
              </MenuItem>
              <Divider />
              <MenuItem
                icon={<Pencil size={12} />}
                shortcut="F2"
                onClick={() => {
                  setOpError(null);
                  setEditing({ kind: "rename", dir: menu.entry!.path, entry: menu.entry! });
                  setMenu(null);
                }}
              >
                Rename
              </MenuItem>
              <MenuItem
                icon={<Trash2 size={12} />}
                shortcut="Del"
                danger
                onClick={() => {
                  setPendingDelete(menuTargets(menu.entry));
                  setMenu(null);
                }}
              >
                Delete
              </MenuItem>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Divider() {
  return <div className="mx-2 my-1 h-px bg-border" />;
}

function MenuItem({
  children,
  icon,
  danger,
  shortcut,
  onClick,
}: {
  children: React.ReactNode;
  icon: React.ReactNode;
  danger?: boolean;
  shortcut?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[12px] transition-colors",
        danger ? "text-accent hover:bg-accent hover:text-white" : "text-text-secondary hover:bg-surface-raised hover:text-text",
      )}
    >
      {icon}
      <span className="flex-1">{children}</span>
      {shortcut && <span className="text-[10px] text-text-disabled">{shortcut}</span>}
    </button>
  );
}

function Row({
  entry,
  depth,
  expanded,
  active,
  selected,
  cut,
  dropTarget,
  git,
  onClick,
  onContextMenu,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  entry: DirEntry;
  depth: number;
  expanded: boolean;
  active: boolean;
  selected: boolean;
  cut: boolean;
  dropTarget: boolean;
  git?: string;
  onClick: (e: React.MouseEvent) => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
}) {
  const fileGit = git && git !== "dir-dirty" ? git : undefined;
  const nameColor = fileGit ? GIT_COLOR[fileGit] : undefined;
  return (
    <button
      draggable
      onClick={onClick}
      onContextMenu={onContextMenu}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        "flex w-full items-center gap-1.5 py-[3px] pr-2 text-left text-[12px] transition-colors",
        selected
          ? "bg-accent-dim text-text-emphasis"
          : active
            ? "bg-surface-raised text-text-emphasis"
            : "text-text-secondary hover:bg-overlay hover:text-text",
        dropTarget && "ring-1 ring-inset ring-accent",
        cut && "opacity-50",
      )}
      style={{ paddingLeft: `${8 + depth * 12}px` }}
    >
      {entry.is_dir ? (
        <>
          <ChevronRight
            size={12}
            className={cn("shrink-0 text-text-muted transition-transform", expanded && "rotate-90")}
          />
          {expanded ? (
            <FolderOpen size={13} className="shrink-0" style={{ color: "#c09553" }} />
          ) : (
            <Folder size={13} className="shrink-0" style={{ color: "#c09553" }} />
          )}
        </>
      ) : (
        <>
          <span className="w-3 shrink-0" />
          <FileGlyph name={entry.name} />
        </>
      )}
      <span
        className={cn("truncate", fileGit === "deleted" && "line-through opacity-70")}
        style={{ color: nameColor }}
      >
        {entry.name}
      </span>
      {fileGit ? (
        <span
          className="ml-auto shrink-0 pl-1 font-mono text-[10px] font-semibold"
          style={{ color: GIT_COLOR[fileGit] }}
        >
          {GIT_LETTER[fileGit]}
        </span>
      ) : git === "dir-dirty" ? (
        <span className="ml-auto shrink-0 pl-1 text-[10px]" style={{ color: "#e2c08d" }}>
          ●
        </span>
      ) : null}
    </button>
  );
}
