"use client";
/** Route table for the signed-in product. Each screen loads on demand. */
import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { Private, useSession } from "./session";
import { PageSkeleton } from "./ui";

const Loading = () => (
  <div className="lm-page">
    <PageSkeleton />
  </div>
);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function screen<P = any>(load: () => Promise<ComponentType<P>>) {
  return dynamic(load, { loading: Loading });
}
const AuthPage = screen(() => import("./auth-pages").then((m) => m.AuthPage));
const ResetPage = screen(() => import("./auth-pages").then((m) => m.ResetPage));
const ChatPage = screen(() => import("./chat").then((m) => m.ChatPage));
const Dashboard = screen(() => import("./dashboard").then((m) => m.Dashboard));
const Wakeels = screen(() => import("./marketplace").then((m) => m.Wakeels));
const HireForm = screen(() => import("./marketplace").then((m) => m.HireForm));
const HiringRequests = screen(() => import("./hiring").then((m) => m.HiringRequests));
const HiringDetail = screen(() => import("./hiring").then((m) => m.HiringDetail));
const Workspaces = screen(() => import("./workspace").then((m) => m.Workspaces));
const Workspace = screen(() => import("./workspace").then((m) => m.Workspace));
const Messages = screen(() => import("./messages").then((m) => m.Messages));
const Cases = screen(() => import("./case-pages").then((m) => m.Cases));
const CaseWizard = screen(() => import("./case-pages").then((m) => m.CaseWizard));
const CaseDetail = screen(() => import("./case-pages").then((m) => m.CaseDetail));
const Documents = screen(() => import("./documents").then((m) => m.Documents));
const CalendarPage = screen(() => import("./calendar").then((m) => m.CalendarPage));
const Agreements = screen(() => import("./agreement-pages").then((m) => m.Agreements));
const AgreementDetail = screen(() => import("./agreement-pages").then((m) => m.AgreementDetail));
const NewAgreement = screen(() => import("./agreement-pages").then((m) => m.NewAgreement));
const PreparationForm = screen(() => import("./agreement-pages").then((m) => m.PreparationForm));
const MultiPartyWizard = screen(() => import("./multiparty").then((m) => m.MultiPartyWizard));
const Invitations = screen(() => import("./multiparty").then((m) => m.Invitations));
const InviteLanding = screen(() => import("./multiparty").then((m) => m.InviteLanding));
const Notifications = screen(() => import("./management").then((m) => m.Notifications));
const Profile = screen(() => import("./management").then((m) => m.Profile));
const Settings = screen(() => import("./management").then((m) => m.Settings));
const Administration = screen(() => import("./management").then((m) => m.Administration));
const Library = screen(() => import("./library").then((m) => m.Library));
const LibraryDocumentPage = screen(() => import("./library-document").then((m) => m.LibraryDocumentPage));

export default function PlatformPage({ path }: { path: string[] }) {
  const { user, loading } = useSession();
  const [page, id, third, fourth] = path;
  if (page === "login" || page === "register")
    return <AuthPage register={page === "register"} />;
  if (page === "forgot-password" || page === "reset-password")
    return <ResetPage forgot={page === "forgot-password"} />;
  if (page === "ask")
    return loading ? (
      <Loading />
    ) : (
      <ChatPage key={(user?.id || "guest") + ":" + id} id={id} />
    );
  if (page === "wakeels")
    return (
      <main id="main" className="lm-page" key={path.join("/")}>
        <Wakeels id={id} />
      </main>
    );
  // The emailed invitation link works before sign-in; it asks the visitor to log in or register.
  if (page === "agreements" && id === "invite")
    return (
      <main id="main" className="lm-page narrow">
        <InviteLanding />
      </main>
    );
  let content;
  let role: "user" | "wakeel" | "admin" | undefined;
  let width = "";
  if (page === "dashboard") content = <Dashboard />;
  else if (page === "hire") {
    role = "user";
    width = "narrow";
    content = <HireForm wakeelId={id} />;
  } else if (page === "hiring")
    content = id ? <HiringDetail id={id} /> : <HiringRequests />;
  else if (page === "workspaces")
    content = id ? <Workspace key={id} id={id} /> : <Workspaces />;
  else if (page === "messages") {
    width = "wide";
    content = <Messages key={id || "list"} id={id} />;
  } else if (page === "agreements") {
    if (id === "request") {
      role = "user";
      width = "narrow";
      content = <PreparationForm conversationId={third} />;
    } else if (id === "new") {
      role = "wakeel";
      content = <NewAgreement conversationId={third} preparationId={fourth} />;
    } else if (id === "create") content = <MultiPartyWizard relationshipId={third} />;
    else if (id === "invitations") content = <Invitations />;
    else content = id ? <AgreementDetail key={id} id={id} /> : <Agreements />;
  } else if (page === "cases") {
    if (id === "new") content = <CaseWizard relationshipId={third} />;
    else if (id && third === "edit") content = <CaseWizard caseId={id} />;
    else content = id ? <CaseDetail key={id} id={id} /> : <Cases />;
  } else if (page === "documents") content = <Documents />;
  else if (page === "calendar") content = <CalendarPage />;
  else if (page === "profile") content = <Profile />;
  else if (page === "settings") content = <Settings />;
  else if (page === "notifications") content = <Notifications />;
  else if (page === "admin") {
    role = "admin";
    width = "wide";
    content =
      id === "library" ? third ? <LibraryDocumentPage key={third} id={third} /> : <Library /> : <Administration />;
  }
  return (
    <Private role={role}>
      <main id="main" className={"lm-page " + width} key={path.join("/")}>
        {content}
      </main>
    </Private>
  );
}
