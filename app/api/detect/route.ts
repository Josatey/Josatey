import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const endpoint = process.env.ULTRALYTICS_ENDPOINT_URL;
  const apiKey = process.env.ULTRALYTICS_API_KEY;

  if (!endpoint) {
    return NextResponse.json(
      { error: "ULTRALYTICS_ENDPOINT_URL is not configured in .env.local" },
      { status: 500 }
    );
  }
  if (!apiKey) {
    return NextResponse.json(
      { error: "ULTRALYTICS_API_KEY is not configured in .env.local" },
      { status: 500 }
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data with an image file." },
      { status: 400 }
    );
  }

  const file = form.get("file") ?? form.get("image");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "No image file provided (field name 'file')." },
      { status: 400 }
    );
  }

  // Forward the image to the Ultralytics endpoint as multipart/form-data.
  const upstream = new FormData();
  upstream.append("file", file, file.name);
  // Pass through optional inference parameters if the client supplied them.
  for (const key of ["conf", "iou", "imgsz", "model"]) {
    const value = form.get(key);
    if (typeof value === "string") upstream.append(key, value);
  }

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "x-api-key": apiKey },
      body: upstream,
    });

    const text = await res.text();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }

    if (!res.ok) {
      return NextResponse.json(
        {
          error: "Upstream model request failed.",
          status: res.status,
          details: data,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ results: data });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Failed to reach the model endpoint.",
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 502 }
    );
  }
}