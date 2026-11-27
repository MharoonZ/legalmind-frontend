"use client";
/** Document library: every private file the account can access, across cases and workspaces. */
import { useState } from "react";
import type { Document } from "@/lib/platform";
import { DocumentList } from "./documents-ui";
import { Card, DataState, EmptyState, More, PageHeader, SearchInput, useData } from "./ui";

export function Documents() {
  const list = useData<Document[]>("/documents");
  const [query, setQuery] = useState("");
  const [context, setContext] = useState("");
  const needle = query.trim().toLowerCase();
  return (
    <>
      <PageHeader
        title="Documents"
        subtitle="Files shared in your cases, workspaces and hiring requests. Only the participants of each record can open them."
      />
      <div className="lm-toolbar">
        <SearchInput value={query} onChange={setQuery} placeholder="Search by title or file name" />
        <select
          className="lm-input"
          aria-label="Filter by source"
          value={context}
          onChange={(event) => setContext(event.target.value)}
        >
          <option value="">All sources</option>
          <option value="case">Cases</option>
          <option value="workspace">Workspaces</option>
          <option value="hiring request">Hiring requests</option>
        </select>
      </div>
      <Card flush>
        <DataState
          result={list}
          empty={
            <EmptyState icon="folder" title="No documents yet">
              Upload documents from a case, a workspace or a hiring request. They will be listed here.
            </EmptyState>
          }
        >
          {(rows) => {
            const shown = rows.filter(
              (file) =>
                (!context || file.context === context) &&
                (!needle ||
                  [file.title, file.filename, file.case_title, file.description].some((value) =>
                    value?.toLowerCase().includes(needle),
                  )),
            );
            return shown.length ? (
              <DocumentList documents={shown} showContext />
            ) : (
              <EmptyState icon="search" title="No documents match your search">
                Try a different title, file name or source.
              </EmptyState>
            );
          }}
        </DataState>
        <More {...list} />
      </Card>
    </>
  );
}
