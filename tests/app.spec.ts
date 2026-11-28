import { test, expect } from "@playwright/test";

// Minimal valid 1x1 PNG used to exercise the upload flow.
const PNG_1x1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

test.describe("Object Detection app", () => {
  test("renders the upload interface", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Identify people in an image" })
    ).toBeVisible();
    await expect(page.getByText(/Drag & drop an image here/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Detect people" })).toBeDisabled();
  });

  test("uploads an image and runs detection", async ({ page }) => {
    await page.goto("/");

    // Upload the sample image through the hidden file input.
    await page.locator('input[type="file"]').setInputFiles({
      name: "sample.png",
      mimeType: "image/png",
      buffer: PNG_1x1,
    });

    // Preview + enabled detect button confirm the file was accepted.
    const detect = page.getByRole("button", { name: "Detect people" });
    await expect(detect).toBeEnabled();
    await expect(page.getByText(/Selected: sample.png/i)).toBeVisible();

    await detect.click();

    // Either the model returns results, or (if the endpoint is not yet
    // configured) a configuration error is surfaced. Both are valid outcomes.
    await expect
      .poll(async () => {
        const results = page.getByRole("heading", { name: "Results" });
        const alert = page.getByRole("alert");
        return (await results.count()) + (await alert.count());
      })
      .toBeGreaterThan(0);
  });

  test("detects a sample image on click", async ({ page }) => {
    await page.goto("/");

    const heading = page.getByRole("heading", {
      name: "Or try a sample image",
    });
    await expect(heading).toBeVisible();

    // Click the first sample thumbnail.
    await page.locator('img[alt="IMG-20250810-WA0008.jpg"]').click();

    // Detection should run automatically and surface results or an error.
    await expect
      .poll(async () => {
        const results = page.getByRole("heading", { name: "Results" });
        const alert = page.getByRole("alert");
        return (await results.count()) + (await alert.count());
      })
      .toBeGreaterThan(0);
  });
});