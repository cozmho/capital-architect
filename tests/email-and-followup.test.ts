import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  resolveResultsRoute,
  buildAssessmentCompleteEmail,
  buildPaymentConfirmationEmail,
  buildAdminNewLeadAlertEmail,
  buildFollowUpEmail,
} from "../lib/email-templates";

describe("email templates — routing and HTML escaping", () => {
  const origBaseUrl = process.env.NEXT_PUBLIC_BASE_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_BASE_URL = "https://capitalarchitect.tech/";
  });

  afterEach(() => {
    if (origBaseUrl === undefined) delete process.env.NEXT_PUBLIC_BASE_URL;
    else process.env.NEXT_PUBLIC_BASE_URL = origBaseUrl;
    vi.restoreAllMocks();
  });

  it("routes Pre-Business Tier C to prelaunch and Business Tier C to repair", () => {
    expect(resolveResultsRoute("C", "pre-business")).toBe("prelaunch");
    expect(resolveResultsRoute("C", "business")).toBe("repair");
    expect(resolveResultsRoute("C", null)).toBe("repair");
    expect(resolveResultsRoute("B", "pre-business")).toBe("prep");
    expect(resolveResultsRoute("A", "business")).toBe("ready");

    const preFollowUp = buildFollowUpEmail("Sam", "C", 2, "pre-business");
    expect(preFollowUp).toContain(
      'href="https://capitalarchitect.tech/assess/results/prelaunch"'
    );

    const bizFollowUp = buildFollowUpEmail("Sam", "C", 2, "business");
    expect(bizFollowUp).toContain(
      'href="https://capitalarchitect.tech/assess/results/repair"'
    );
  });

  it("escapes HTML injection payloads in all email builders and sanitizes invalid routes", () => {
    const xss = '<script>alert("xss")</script>';

    const assessHtml = buildAssessmentCompleteEmail(
      xss,
      70,
      "B",
      "../../evil"
    );
    expect(assessHtml).not.toContain("<script>");
    expect(assessHtml).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
    expect(assessHtml).toContain(
      'href="https://capitalarchitect.tech/assess/results/prep"'
    );

    const payHtml = buildPaymentConfirmationEmail(xss, '<b>Kit</b>', 4700);
    expect(payHtml).not.toContain("<script>");
    expect(payHtml).not.toContain("<b>Kit</b>");
    expect(payHtml).toContain("&lt;b&gt;Kit&lt;/b&gt;");

    const alertHtml = buildAdminNewLeadAlertEmail({
      name: xss,
      email: 'bad<img src=x>@test.com',
      score: 50,
      tier: "C",
      path: "pre-business",
    });
    expect(alertHtml).not.toContain("<script>");
    expect(alertHtml).not.toContain("<img");

    const followUpHtml = buildFollowUpEmail("<img/src=x>", "C", 3, "pre-business");
    expect(followUpHtml).not.toContain("<img");
    expect(followUpHtml).toContain("&lt;img/src=x&gt;");
  });
});

describe("GET /api/cron/follow-up path forwarding", () => {
  const origCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    vi.resetModules();
    process.env.CRON_SECRET = "cron_secret_test";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (origCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = origCronSecret;
  });

  it("passes lead.path to sendFollowUpEmail so Pre-Business Tier C links to prelaunch", async () => {
    const sendFollowUpEmailMock = vi.fn().mockResolvedValue({ success: true });
    const updateMock = vi.fn().mockResolvedValue({});

    vi.doMock("@/lib/prisma", () => ({
      getPrismaClient: () => ({
        lead: {
          findMany: async () => [
            {
              id: "lead_pre_c",
              email: "pre@test.com",
              ownerName: "Pre Founder",
              businessName: "Pre-Business",
              tier: "C",
              path: "pre-business",
              createdAt: new Date(Date.now() - (3 * 86_400_000 + 60_000)),
            },
          ],
          update: updateMock,
        },
      }),
    }));

    vi.doMock("@/app/actions/emails", () => ({
      sendFollowUpEmail: sendFollowUpEmailMock,
    }));

    const { GET } = await import("../app/api/cron/follow-up/route");
    const req = new Request("http://localhost/api/cron/follow-up", {
      headers: { authorization: "Bearer cron_secret_test" },
    });
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(sendFollowUpEmailMock).toHaveBeenCalledWith(
      "pre@test.com",
      "Pre Founder",
      "C",
      3,
      "pre-business"
    );
    expect(updateMock).toHaveBeenCalledTimes(1);
  });
});
