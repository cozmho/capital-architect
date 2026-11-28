"use client";

interface ComplianceItem {
  id: string;
  label: string;
  status: "pass" | "fail" | "pending";
  description: string;
}

interface ComplianceAuditProps {
  items: ComplianceItem[];
}

export default function ComplianceAudit({ items }: ComplianceAuditProps) {
  const allPass = items.every((i) => i.status !== "fail");

  const stats = {
    total: items.length,
    passed: items.filter((i) => i.status === "pass").length,
    pending: items.filter((i) => i.status === "pending").length,
    failed: items.filter((i) => i.status === "fail").length,
  };

  const statusColor = (status: string) => {
    switch (status) {
      case "pass": return "text-green-400";
      case "fail": return "text-red-400";
      case "pending": return "text-amber-400";
      default: return "";
    }
  };

  const statusIcon = (status: string) => {
    switch (status) {
      case "pass": return "✓";
      case "fail": return "✗";
      case "pending": return "○";
      default: return "";
    }
  };

  return (
    <div className="compliance-audit rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 backdrop-blur-sm">
      <header className="compliance-header">
        <h2 className="text-xl font-semibold text-white mb-2">MCP-20 Compliance Audit</h2>
        <p className="text-sm text-zinc-400 mb-4">
          Pre-flight checklist for credit compliance
        </p>

        <div className="grid grid-cols-4 gap-4 text-center mb-6">
          <div>
            <div className="text-2xl font-bold text-white">{stats.total}</div>
            <div className="text-xs text-zinc-400">Total</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-green-400">{stats.passed}</div>
            <div className="text-xs text-zinc-400">Pass</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-amber-400">{stats.pending}</div>
            <div className="text-xs text-zinc-400">Pending</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-red-400">{stats.failed}</div>
            <div className="text-xs text-zinc-400">Fail</div>
          </div>
        </div>
      </header>

      <div className="space-y-3">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex items-start gap-3 p-3 rounded-xl border border-zinc-800/60"
          >
            <div className="flex-shrink-0 mt-0.5">
              <span className={`w-6 h-6 flex items-center justify-center rounded-full text-sm font-bold ${statusColor(item.status)}`}>
                {statusIcon(item.status)}
              </span>
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <h3 className={`text-sm font-medium ${statusColor(item.status)}`}>
                  {item.label}
                </h3>
                <span className="text-xs uppercase tracking-wider text-zinc-500">
                  {item.status}
                </span>
              </div>
              <p className="mt-1 text-sm text-zinc-400">{item.description}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}