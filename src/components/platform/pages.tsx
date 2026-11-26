"use client";
import { Private, useSession } from "./session";
import { AuthPage, ResetPage } from "./auth-pages";
import { ChatPage } from "./chat";
import { Dashboard, Messages, PreparationForm, Wakeels } from "./marketplace";
import { AgreementDetail, Agreements, NewAgreement } from "./agreement-pages";
import { Administration, Cases, Notifications, Profile } from "./management";

export default function PlatformPage({ path }: { path: string[] }) {
  const { user } = useSession();
  const [page, id, third, fourth] = path;
  if (page === "login" || page === "register")
    return <AuthPage register={page === "register"} />;
  if (page === "forgot-password" || page === "reset-password")
    return <ResetPage forgot={page === "forgot-password"} />;
  if (page === "ask")
    return <ChatPage key={(user?.id || "guest") + ":" + id} id={id} />;
  if (page === "wakeels")
    return (
      <div className="lm-container">
        <Wakeels id={id} />
      </div>
    );
  let content;
  if (page === "dashboard") content = <Dashboard />;
  else if (page === "messages")
    content = <Messages key={id || "list"} id={id} />;
  else if (page === "agreements") {
    if (id === "request")
      content = (
        <Private role="user">
          <PreparationForm conversationId={third} />
        </Private>
      );
    else if (id === "new")
      content = (
        <Private role="wakeel">
          <NewAgreement conversationId={third} preparationId={fourth} />
        </Private>
      );
    else content = id ? <AgreementDetail id={id} /> : <Agreements />;
  } else if (page === "cases")
    content = (
      <Cases
        key={id || "list"}
        id={id === "new" ? undefined : id}
        newAgreement={id === "new" ? third : undefined}
      />
    );
  else if (page === "profile" || page === "settings")
    content = <Profile settings={page === "settings"} />;
  else if (page === "notifications") content = <Notifications />;
  else if (page === "admin")
    content = (
      <Private role="admin">
        <Administration />
      </Private>
    );
  return (
    <Private>
      <main className="lm-container" key={path.join("/")}>
        {content}
      </main>
    </Private>
  );
}
