import { useRef, useState } from "react";
import {
  Download,
  File as FileIcon,
  FilePlus,
  FileText,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import pythonIcon from "@/assets/python.svg";
import { MAX_NAME, shortName } from "@/lib/fileNames";
import { download, pickFiles } from "@/lib/files";
import { projectFiles, useFileList } from "@/storage/projectFiles";
import { useToast } from "@/ui/Toast";
import { FileEditor } from "./FileEditor";

const MAX_UPLOAD = 50 * 1024 * 1024;
const sizeText = (n: number) =>
  n < 1024
    ? `${n} B`
    : n < 1024 * 1024
      ? `${(n / 1024).toFixed(1)} KB`
      : `${(n / 1024 / 1024).toFixed(1)} MB`;

interface Props {
  /** Opens a text file. Without it, the file opens in a dialog. */
  onOpen?: (path: string) => void;
  onClose?: () => void;
  /** The file being edited. */
  active?: string;
}

export function FilesPanel({ onOpen, onClose, active }: Props) {
  const files = useFileList();
  const toast = useToast();
  const [over, setOver] = useState(false);
  const [naming, setNaming] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const cancelled = useRef(false);
  const open = onOpen ?? setEditing;

  /** Returns false if the name is taken. */
  const create = (typed: string) => {
    const name = shortName(typed);
    if (projectFiles.has(name)) {
      toast({ message: `There is already a file called ${name}.` });
      return false;
    }
    projectFiles.write(name, "");
    open(name);
    return true;
  };

  const add = async (picked: File[]) => {
    const tooBig = picked.filter((f) => f.size > MAX_UPLOAD);
    const good = picked.filter((f) => f.size <= MAX_UPLOAD);
    const names: string[] = [];
    for (const file of good) {
      const data = new Uint8Array(await file.arrayBuffer());
      // A shortened name must not replace a different file.
      const long = file.name.length > MAX_NAME;
      const path = long ? projectFiles.freeName(file.name) : file.name;
      projectFiles.write(path, data);
      names.push(path);
    }
    if (tooBig.length)
      toast({
        message: `${tooBig[0].name} is larger than 50 MB, so it was not added.`,
      });
    else if (good.length)
      toast({
        message:
          good.length === 1
            ? names[0] === good[0].name
              ? `Added ${names[0]}`
              : `The name was too long, so it was added as ${names[0]}`
            : `Added ${good.length} files`,
      });
  };
  const remove = (path: string) => {
    const data = projectFiles.bytes(path);
    projectFiles.remove(path);
    toast({
      message: `Deleted ${path}`,
      undo: () => {
        if (data) projectFiles.write(path, data);
      },
    });
  };

  return (
    <div
      className="files"
      data-over={over || undefined}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        add([...e.dataTransfer.files]);
      }}
    >
      <div className="files-head">
        <h2>Explorer</h2>
        <button
          className="icon-btn"
          aria-label="New file"
          title="New file"
          onClick={() => {
            cancelled.current = false;
            setNaming(true);
          }}
        >
          <FilePlus size={16} />
        </button>
        <button
          className="icon-btn"
          aria-label="Upload files"
          title="Upload files"
          onClick={() => pickFiles("", add)}
        >
          <Upload size={16} />
        </button>
        {onClose && (
          <button
            className="icon-btn"
            aria-label="Close files"
            title="Close"
            onClick={onClose}
          >
            <X size={17} />
          </button>
        )}
      </div>
      {naming && (
        <div className="files-new">
          <FileText size={16} />
          <input
            aria-label="New file name"
            placeholder="data.txt"
            autoFocus
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            onKeyDown={(e) => {
              if (e.key === "Escape") cancelled.current = true;
              if (e.key === "Escape" || e.key === "Enter")
                e.currentTarget.blur();
            }}
            onBlur={(e) => {
              const name = e.target.value
                .replace(/[\\/:*?"<>|]/g, "")
                .trim();
              const usable = name && !/^\.+$/.test(name);
              if (cancelled.current || !usable || create(name))
                setNaming(false);
              else e.target.select();
            }}
          />
        </div>
      )}
      {files.length ? (
        <ul>
          {files.map(({ path, size }) => {
            const text = projectFiles.text(path) !== null;
            const icon = path.endsWith(".py") ? (
              <img src={pythonIcon} alt="" width="16" height="16" />
            ) : text ? (
              <FileText size={16} />
            ) : (
              <FileIcon size={16} />
            );
            return (
              <li key={path} data-active={path === active || undefined}>
                {text ? (
                  <button
                    className="files-name"
                    title={`Open ${path}`}
                    onClick={() => open(path)}
                  >
                    {icon}
                    <span>{path}</span>
                  </button>
                ) : (
                  <span className="files-name" title={path}>
                    {icon}
                    <span>{path}</span>
                  </span>
                )}
                <small>{sizeText(size)}</small>
                <span className="files-actions">
                  <button
                    className="icon-btn"
                    aria-label={`Download ${path}`}
                    title="Download"
                    onClick={() =>
                      download(
                        path.split("/").at(-1)!,
                        projectFiles.bytes(path)!,
                        "application/octet-stream",
                      )
                    }
                  >
                    <Download size={15} />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={`Delete ${path}`}
                    title="Delete"
                    onClick={() => remove(path)}
                  >
                    <Trash2 size={15} />
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        !naming && <p className="files-note">No files yet.</p>
      )}
      <p className="files-note">Files your programs create appear here.</p>
      {editing && (
        <FileEditor
          key={editing}
          path={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
