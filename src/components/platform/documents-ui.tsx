"use client";
/** Shared document list, upload dialog and rating dialog. */
import { useState } from "react";
import Link from "next/link";
import {
  api,
  day,
  DOCUMENT_KINDS,
  download,
  fileSize,
  title as titleCase,
  type Document,
} from "@/lib/platform";
import { Icon } from "./icons";
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  FileDrop,
  Stars,
  useAction,
  useToast,
} from "./ui";

export function DocumentList({
  documents,
  people,
  showContext,
  emptyText = "No documents have been added yet.",
}: {
  documents: Document[];
  people?: Record<string, string>;
  /** Show which case or workspace each file belongs to (library view). */
  showContext?: boolean;
  emptyText?: string;
}) {
  const { busy, run } = useAction();
  if (!documents.length) return <EmptyState icon="folder" title={emptyText} />;
  return (
    <div className="lm-table-wrap">
      <table className="lm-table responsive">
        <thead>
          <tr>
            <th>Document</th>
            <th>Type</th>
            {showContext && <th>Belongs to</th>}
            <th>Uploaded</th>
            <th>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {documents.map((file) => (
            <tr key={file.id}>
              <td data-label="Document">
                <span className="lm-row nowrap" style={{ gap: 10 }}>
                  <Icon name="file" className="lm-subtle" />
                  <span style={{ minWidth: 0 }}>
                    <span className="lm-strong" style={{ display: "block", overflowWrap: "anywhere" }}>
                      {file.title || file.filename}
                    </span>
                    <span className="lm-tiny lm-subtle">
                      {file.filename}
                      {file.size ? " · " + fileSize(file.size) : ""}
                    </span>
                    {file.description && (
                      <span className="lm-tiny lm-muted" style={{ display: "block" }}>
                        {file.description}
                      </span>
                    )}
                  </span>
                </span>
              </td>
              <td data-label="Type">
                <Badge plain>{titleCase(file.kind || "other")}</Badge>
              </td>
              {showContext && (
                <td data-label="Belongs to">
                  {file.case_id ? (
                    <Link href={"/cases/" + file.case_id}>{file.case_title || "Case"}</Link>
                  ) : file.relationship_id ? (
                    <Link href={"/workspaces/" + file.relationship_id}>Workspace</Link>
                  ) : file.hiring_request_id ? (
                    <Link href={"/hiring/" + file.hiring_request_id}>Hiring request</Link>
                  ) : (
                    "—"
                  )}
                </td>
              )}
              <td data-label="Uploaded">
                <span className="lm-small">
                  {day(file.created_at)}
                  {(file.uploader_name || (file.uploader_id && people?.[file.uploader_id])) && (
                    <span className="lm-subtle">
                      {" · "}
                      {file.uploader_name || people?.[file.uploader_id!]}
                    </span>
                  )}
                </span>
              </td>
              <td className="num">
                <Button
                  variant="secondary"
                  size="small"
                  icon="download"
                  busy={busy === file.id}
                  onClick={() =>
                    void run(file.id, () => download("/documents/" + file.id, file.filename))
                  }
                >
                  Download
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Upload dialog. `path` is the API upload endpoint, e.g.
 * "/cases/{id}/attachments", "/relationships/{id}/documents" or "/hiring-requests/{id}/documents".
 */
export function UploadDialog({
  open,
  onClose,
  path,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  path: string;
  onDone?: (file: Document) => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("other");
  const [description, setDescription] = useState("");
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Upload a document"
      description="Documents are private to the participants of this record."
    >
      <label className="lm-field">
        <span>
          Title <span className="lm-optional">(optional)</span>
        </span>
        <input value={title} maxLength={180} placeholder="e.g. Sale deed, page 1–4" onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="lm-field">
        <span>Document type</span>
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {DOCUMENT_KINDS.map((value) => (
            <option key={value} value={value}>
              {titleCase(value)}
            </option>
          ))}
        </select>
      </label>
      <label className="lm-field">
        <span>
          Description <span className="lm-optional">(optional)</span>
        </span>
        <textarea value={description} rows={2} maxLength={2000} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <FileDrop
        onUpload={async (file) => {
          const form = new FormData();
          form.append("file", file);
          form.append("title", title.trim());
          form.append("kind", kind);
          form.append("description", description.trim());
          const stored = await api<Document>(path, form);
          toast.success("Document uploaded.");
          setTitle("");
          setDescription("");
          setKind("other");
          onDone?.(stored);
          onClose();
        }}
      />
    </Dialog>
  );
}

/** Rating dialog for a closed case or an ended engagement. */
export function RatingDialog({
  open,
  onClose,
  title,
  description,
  criteria,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** [api field, label] pairs, e.g. ["professionalism", "Professionalism"]. */
  criteria: [string, string][];
  /** Receives { overall, body, ...criteria }. Throw to show the error. */
  onSubmit: (rating: Record<string, number | string>) => Promise<void>;
}) {
  const toast = useToast();
  const { busy, run } = useAction();
  const [scores, setScores] = useState<Record<string, number>>({});
  const [body, setBody] = useState("");
  const [missing, setMissing] = useState(false);
  const all: [string, string][] = [["overall", "Overall rating"], ...criteria];
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            busy={busy === "rate"}
            onClick={() => {
              if (all.some(([key]) => !scores[key])) {
                setMissing(true);
                return;
              }
              void run("rate", async () => {
                await onSubmit({ ...scores, body: body.trim() });
                toast.success("Thank you. Your rating was submitted.");
                onClose();
              });
            }}
          >
            Submit rating
          </Button>
        </>
      }
    >
      <div className="lm-stack tight">
        {all.map(([key, label]) => (
          <div key={key} className="lm-row between nowrap">
            <span className={key === "overall" ? "lm-strong" : ""}>{label}</span>
            <Stars
              label={label}
              value={scores[key] || 0}
              onChange={(value) => setScores((current) => ({ ...current, [key]: value }))}
            />
          </div>
        ))}
      </div>
      {missing && all.some(([key]) => !scores[key]) && (
        <p className="lm-error" role="alert">
          Please rate every item before submitting.
        </p>
      )}
      <label className="lm-field">
        <span>
          Written review <span className="lm-optional">(optional)</span>
        </span>
        <textarea
          value={body}
          rows={4}
          maxLength={3000}
          placeholder="Describe your experience. Reviews are shown on the Wakeel's public profile without your name."
          onChange={(e) => setBody(e.target.value)}
        />
      </label>
    </Dialog>
  );
}
