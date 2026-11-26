"use client";
import { Private, useSession } from "./session";
import dynamic from "next/dynamic";
const Loading = () => (
  <div className="lm-route-loading" role="status">
    <span className="lm-skeleton" />
    <p>Opening your workspace…</p>
  </div>
);
const AuthPage = dynamic(() => import("./auth-pages").then((m) => m.AuthPage), {
  loading: Loading,
});
const ResetPage = dynamic(
  () => import("./auth-pages").then((m) => m.ResetPage),
  { loading: Loading },
);
const ChatPage = dynamic(() => import("./chat").then((m) => m.ChatPage), {
  loading: Loading,
});
const Dashboard = dynamic(
  () => import("./marketplace").then((m) => m.Dashboard),
  { loading: Loading },
);
const Messages = dynamic(
  () => import("./marketplace").then((m) => m.Messages),
  { loading: Loading },
);
const PreparationForm = dynamic(
  () => import("./marketplace").then((m) => m.PreparationForm),
  { loading: Loading },
);
const Wakeels = dynamic(() => import("./marketplace").then((m) => m.Wakeels), {
  loading: Loading,
});
const AgreementDetail = dynamic(
  () => import("./agreement-pages").then((m) => m.AgreementDetail),
  { loading: Loading },
);
const Agreements = dynamic(
  () => import("./agreement-pages").then((m) => m.Agreements),
  { loading: Loading },
);
const NewAgreement = dynamic(
  () => import("./agreement-pages").then((m) => m.NewAgreement),
  { loading: Loading },
);
const Administration = dynamic(
  () => import("./management").then((m) => m.Administration),
  { loading: Loading },
);
const Cases = dynamic(() => import("./management").then((m) => m.Cases), {
  loading: Loading,
});
const Notifications = dynamic(
  () => import("./management").then((m) => m.Notifications),
  { loading: Loading },
);
const Profile = dynamic(() => import("./management").then((m) => m.Profile), {
  loading: Loading,
});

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
        create={id === "new"}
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
