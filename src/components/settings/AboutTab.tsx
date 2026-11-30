import * as React from "react";
import { Cloud, ExternalLink, Github, Globe, Linkedin, Lock, Mail, Pencil, Shield } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/store/useApp";
import { t } from "@/lib/i18n";
import { formatBytes } from "@/lib/utils";
import { Badge, InfoRow } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import markSvg from "@/assets/mark.svg?raw";

function Card({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="surface-panel p-4">
      <div className="mb-3">
        <h2 className="text-[13px] font-semibold tracking-[-0.01em]">{title}</h2>
        {description ? <p className="mt-0.5 text-[11.5px] text-muted-foreground">{description}</p> : null}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

const DEVELOPER = {
  name: "Mohammad Javad Emamjomeh",
  role: "Designer & developer",
  github: "https://github.com/MohammadEJZ/",
  githubHandle: "MohammadEJZ",
  email: "mj.emamjomeh1@gmail.com",
  linkedin: "https://linkedin.com/in/mohammad-javad-emamjomeh-9a8848320",
};

export function AboutTab() {
  const { boot, toast } = useApp();

  const open = (url: string) =>
    void api.openUrl(url).catch((e) =>
      toast({ title: t("Could not open link"), description: errorMessage(e), variant: "error" })
    );

  return (
    <div className="space-y-6">
      <div className="surface-panel relative overflow-hidden p-5">
        <div
          className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full opacity-40 blur-3xl"
          style={{ background: "radial-gradient(circle, #4F6BFF 0%, transparent 70%)" }}
        />
        <div className="relative flex flex-wrap items-center gap-4">
          <div className="h-16 w-16 shrink-0 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: markSvg }} />
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{t("IdeaVault")}</h2>
            <p className="text-[12px] text-muted-foreground">{t("Capture ideas. Build possibilities.")}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {t("Version")} {boot?.appVersion} · {boot?.platform === "windows" ? "Windows" : boot?.platform} ·{" "}
              {boot?.vault.ideaCount ?? 0} {t("ideas")}
            </p>
          </div>
          <Badge variant="outline">{t("Local-first")}</Badge>
        </div>
      </div>

      <Card title={t("Developer")} description={t("Who made this app, and how to reach them.")}>
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[17px] font-semibold text-primary">
            {DEVELOPER.name.charAt(0)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-semibold text-foreground">{DEVELOPER.name}</div>
            <div className="text-[11.5px] text-muted-foreground">{DEVELOPER.role}</div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Button variant="outline" size="xs" onClick={() => open(DEVELOPER.github)}>
                <Github className="h-3 w-3" /> @{DEVELOPER.githubHandle}
              </Button>
              <Button variant="outline" size="xs" onClick={() => open(`mailto:${DEVELOPER.email}`)}>
                <Mail className="h-3 w-3" /> <span dir="ltr">{DEVELOPER.email}</span>
              </Button>
              <Button variant="outline" size="xs" onClick={() => open(DEVELOPER.linkedin)}>
                <Linkedin className="h-3 w-3" /> LinkedIn
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <section className="surface-panel p-4">
        <div className="mb-1">
          <h2 className="text-[13px] font-semibold tracking-[-0.01em]">{t("Your data")}</h2>
        </div>
        <div>
          <InfoRow label={t("Vault")}>{boot?.vault.path}</InfoRow>
          <InfoRow label={t("Database")}>{boot?.vault.dbPath}</InfoRow>
          <InfoRow label={t("Ideas")}>{boot?.vault.ideaCount ?? 0}</InfoRow>
          <InfoRow label={t("Attachments")}>{boot?.vault.attachmentCount ?? 0}</InfoRow>
          <InfoRow label={t("Total size")}>{formatBytes(boot?.vault.totalSize ?? 0)}</InfoRow>
        </div>
      </section>

      <Card title={t("Privacy")}>
        <ul className="space-y-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
          <li className="flex gap-2">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {t("No account, no telemetry, no analytics. IdeaVault never sends your ideas anywhere on its own.")}
          </li>
          <li className="flex gap-2">
            <Cloud className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {t("Network access is used only when you connect GitHub, and only to your own repository.")}
          </li>
          <li className="flex gap-2">
            <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {t("Your GitHub token is kept in the Windows Credential Manager encrypted store.")}
          </li>
        </ul>
      </Card>

      <Card title={t("Credits")}>
        <div className="grid gap-1 text-[11.5px] text-muted-foreground">
          <div>{t("Interface & code — built for you with Tauri, React and Rust.")}</div>
          <div>{t("Icons — Lucide (ISC licence).")}</div>
          <div>{t("Persian typography — Vazirmatn by Saber Rastikerdar (SIL OFL 1.1).")}</div>
          <div>{t("Database — SQLite with FTS5.")}</div>
          <div>{t("Editor — TipTap.")}</div>
        </div>
        <Button variant="outline" size="sm" onClick={() => window.open("https://github.com/tauri-apps/tauri", "_blank")}>
          <ExternalLink className="h-3.5 w-3.5" /> {t("Project licence: MIT")}
        </Button>
      </Card>
    </div>
  );
}
