import * as React from "react";
import { FileSpreadsheet, FileText, Loader2, Sparkles } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/store/useApp";
import { t } from "@/lib/i18n";
import { cn, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/inputs";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/overlays";

export interface ReportOptions {
  scope?: string;
  folderId?: string | null;
  tagId?: string | null;
  search?: string | null;
  status?: string | null;
}

/** Export the current selection (or the whole vault) as a print-quality PDF or an Excel workbook. */
export function ReportDialog({
  open,
  onClose,
  options,
  defaultTitle,
}: {
  open: boolean;
  onClose: () => void;
  options?: ReportOptions;
  defaultTitle?: string;
}) {
  const { settings, folders, tags, toast, boot } = useApp();
  const [format, setFormat] = React.useState<"pdf" | "excel">("pdf");
  const [language, setLanguage] = React.useState<string>(settings.language ?? "en");
  const [title, setTitle] = React.useState(defaultTitle ?? "IdeaVault");
  const [folderId, setFolderId] = React.useState(options?.folderId ?? "");
  const [tagId, setTagId] = React.useState(options?.tagId ?? "");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [includeContent, setIncludeContent] = React.useState(true);
  const [busy, setBusy] = React.useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const path = await api.reportExport({
        format,
        language,
        title: title.trim() || "IdeaVault",
        scope: options?.scope ?? "all",
        folderId: folderId || options?.folderId || null,
        tagId: tagId || options?.tagId || null,
        search: options?.search ?? null,
        status: options?.status ?? null,
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
        includeContent,
      });
      if (path) {
        toast({
          title: t("Report saved"),
          description: path,
          variant: "success",
          action: { label: t("Open file"), onClick: () => void api.openPath(path) },
        });
        onClose();
      }
    } catch (e) {
      toast({ title: t("Could not create the report"), description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent size="default">
        <DialogHeader
          title={t("Export report")}
          description={t("A print-quality PDF with your chosen language, or an Excel workbook with every field.")}
        />
        <DialogBody className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setFormat("pdf")}
              className={cn(
                "flex items-start gap-2 rounded-xl border p-3 text-left transition-all",
                format === "pdf"
                  ? "border-primary/50 bg-primary-soft/60"
                  : "border-border hover:bg-surface-muted"
              )}
            >
              <FileText className={cn("mt-0.5 h-4 w-4", format === "pdf" ? "text-primary" : "text-muted-foreground")} />
              <span>
                <span className="block text-[12.5px] font-semibold">PDF</span>
                <span className="block text-[10.5px] text-muted-foreground">{t("Designed report, print quality")}</span>
              </span>
            </button>
            <button
              onClick={() => setFormat("excel")}
              className={cn(
                "flex items-start gap-2 rounded-xl border p-3 text-left transition-all",
                format === "excel"
                  ? "border-primary/50 bg-primary-soft/60"
                  : "border-border hover:bg-surface-muted"
              )}
            >
              <FileSpreadsheet className={cn("mt-0.5 h-4 w-4", format === "excel" ? "text-primary" : "text-muted-foreground")} />
              <span>
                <span className="block text-[12.5px] font-semibold">Excel</span>
                <span className="block text-[10.5px] text-muted-foreground">{t("Spreadsheet with all fields")}</span>
              </span>
            </button>
          </div>

          {format === "pdf" ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>{t("Report language")}</Label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="h-8.5 w-full rounded-lg border border-input bg-surface px-2 text-[12.5px]"
                >
                  <option value="en">English</option>
                  <option value="fa">فارسی</option>
                  <option value="ar">العربية</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>{t("Title")}</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} className="h-8.5" />
              </div>
            </div>
          ) : null}

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>{t("Folder")}</Label>
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="h-8.5 w-full rounded-lg border border-input bg-surface px-2 text-[12.5px]"
              >
                <option value="">{t("Every folder")}</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.path || f.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>{t("Tag")}</Label>
              <select
                value={tagId}
                onChange={(e) => setTagId(e.target.value)}
                className="h-8.5 w-full rounded-lg border border-input bg-surface px-2 text-[12.5px]"
              >
                <option value="">{t("Any tag")}</option>
                {tags.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>{t("From date")}</Label>
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-8.5" />
            </div>
            <div className="space-y-1">
              <Label>{t("To date")}</Label>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-8.5" />
            </div>
          </div>

          {format === "pdf" ? (
            <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-[12px]">
              <span>
                {t("Include the full Markdown content")}
                <span className="block text-[10.5px] text-muted-foreground">
                  {t("Turn this off for a compact summary of titles and metadata.")}
                </span>
              </span>
              <input
                type="checkbox"
                checked={includeContent}
                onChange={(e) => setIncludeContent(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
          ) : null}

          <p className="flex items-start gap-2 rounded-lg bg-surface-muted px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            {format === "pdf"
              ? t("The PDF is rendered from a self-contained template with the Vazirmatn font embedded, so Persian and Arabic never break.")
              : t("One row per idea with status, folder, tags, attachments and dates — opens in Excel, LibreOffice or Numbers.")}
          </p>

          {boot?.platform !== "windows" && format === "pdf" ? (
            <p className="text-[10.5px] text-muted-foreground">
              {t("PDF rendering uses the system browser in headless mode.")}
            </p>
          ) : null}
          <p className="text-[10.5px] text-muted-foreground">
            {t("Generated")}: {formatDate(new Date().toISOString())}
          </p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            {t("Cancel")}
          </Button>
          <Button onClick={() => void run()} loading={busy}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {format === "pdf" ? t("Create PDF") : t("Create Excel")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
