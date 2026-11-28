"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  Alert,
  AppBar,
  Box,
  Button,
  Card,
  CardMedia,
  Chip,
  Container,
  Divider,
  LinearProgress,
  Paper,
  Stack,
  Toolbar,
  Typography,
} from "@mui/material";
import ImageIcon from "@mui/icons-material/Image";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import PersonSearchIcon from "@mui/icons-material/PersonSearch";
import RestartAltIcon from "@mui/icons-material/RestartAlt";

type Detection = {
  label: string;
  confidence?: number;
  box?: number[];
};

type ApiResponse = {
  results?: unknown;
  error?: string;
  details?: unknown;
};

const SAMPLES = [
  "IMG-20250810-WA0008.jpg",
  "IMG-20261031-WA0000.jpg",
  "IMG-20261127-WA0019.jpg",
  "IMG-20261127-WA0022.jpg",
  "IMG-20261127-WA0025.jpg",
];

function normalizeDetections(results: unknown): Detection[] {
  const detections: Detection[] = [];

  const pushBox = (box: Record<string, unknown>) => {
    // Prefer a human-readable name/label; fall back to the numeric class id.
    const named = box.name ?? box.label ?? box.class ?? box.cls;
    const label =
      typeof named === "string"
        ? named
        : named != null
          ? String(named)
          : "object";
    const conf = box.confidence ?? box.conf ?? box.score;
    const xyxy = box.box ?? box.xyxy ?? box.bbox;
    let coords: number[] | undefined;
    if (Array.isArray(xyxy)) {
      coords = xyxy as number[];
    } else if (xyxy && typeof xyxy === "object") {
      const b = xyxy as Record<string, unknown>;
      const x1 = b.x1 ?? b.xmin ?? b.left;
      const y1 = b.y1 ?? b.ymin ?? b.top;
      const x2 = b.x2 ?? b.xmax ?? b.right;
      const y2 = b.y2 ?? b.ymax ?? b.bottom;
      if ([x1, y1, x2, y2].every((v) => typeof v === "number")) {
        coords = [x1, y1, x2, y2] as number[];
      }
    }
    detections.push({
      label,
      confidence: typeof conf === "number" ? conf : undefined,
      box: coords,
    });
  };

  const walk = (node: unknown) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node === "object") {
      const obj = node as Record<string, unknown>;
      if ("boxes" in obj && Array.isArray(obj.boxes)) {
        obj.boxes.forEach((b) => {
          if (b && typeof b === "object") pushBox(b as Record<string, unknown>);
        });
      }
      if ("class" in obj || "name" in obj || "label" in obj || "cls" in obj) {
        if ("confidence" in obj || "conf" in obj || "score" in obj) {
          pushBox(obj);
        }
      }
      for (const value of Object.values(obj)) walk(value);
    }
  };

  walk(results);
  return detections;
}

export default function Home() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [raw, setRaw] = useState<ApiResponse | null>(null);

  const detections = useMemo(
    () => normalizeDetections(raw?.results),
    [raw]
  );

  const onSelect = useCallback((selected: File | null) => {
    setError(null);
    setRaw(null);
    if (!selected) return;
    if (!selected.type.startsWith("image/")) {
      setError("Please choose a valid image file.");
      return;
    }
    setFile(selected);
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(selected);
    });
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const dropped = e.dataTransfer.files?.[0] ?? null;
      onSelect(dropped);
    },
    [onSelect]
  );

  const reset = useCallback(() => {
    setFile(null);
    setError(null);
    setRaw(null);
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (inputRef.current) inputRef.current.value = "";
  }, []);

  const runDetection = useCallback(async (target: File) => {
    setLoading(true);
    setError(null);
    setRaw(null);
    try {
      const body = new FormData();
      body.append("file", target, target.name);
      const res = await fetch("/api/detect", { method: "POST", body });
      const data = (await res.json()) as ApiResponse;
      if (!res.ok) {
        throw new Error(data.error || "Detection request failed.");
      }
      setRaw(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const detect = useCallback(() => {
    if (file) runDetection(file);
  }, [file, runDetection]);

  const onSampleClick = useCallback(
    async (src: string, name: string) => {
      setError(null);
      setRaw(null);
      try {
        const resp = await fetch(src);
        if (!resp.ok) throw new Error("Could not load sample image.");
        const blob = await resp.blob();
        const sampleFile = new File([blob], name, { type: blob.type || "image/jpeg" });
        setFile(sampleFile);
        setPreview((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(sampleFile);
        });
        await runDetection(sampleFile);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [runDetection]
  );

  return (
    <>
      <AppBar position="static" color="primary" elevation={0}>
        <Toolbar>
          <PersonSearchIcon sx={{ mr: 1.5 }} />
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            Object Detection
          </Typography>
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
        <Typography variant="h4" gutterBottom>
          Identify people in an image
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 4 }}>
          Upload a photo and the deployed Ultralytics model will detect and
          label any people it finds.
        </Typography>

        <Box
          display="grid"
          gridTemplateColumns={{ xs: "1fr", md: "1fr 1fr" }}
          gap={4}
        >
          {/* Upload / preview */}
          <Paper
            variant="outlined"
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDrop}
            sx={{
              p: 3,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              minHeight: 360,
              borderStyle: "dashed",
              cursor: "pointer",
              transition: "background-color .2s",
              "&:hover": { bgcolor: "action.hover" },
            }}
            onClick={() => inputRef.current?.click()}
          >
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => onSelect(e.target.files?.[0] ?? null)}
            />
            {preview ? (
              <CardMedia
                component="img"
                image={preview}
                alt="Selected preview"
                sx={{
                  maxHeight: 420,
                  maxWidth: "100%",
                  objectFit: "contain",
                  borderRadius: 2,
                }}
              />
            ) : (
              <Stack alignItems="center" spacing={2}>
                <ImageIcon sx={{ fontSize: 64, color: "text.disabled" }} />
                <Typography color="text.secondary">
                  Drag & drop an image here, or click to browse
                </Typography>
                <Button variant="contained" startIcon={<UploadFileIcon />}>
                  Choose image
                </Button>
              </Stack>
            )}
          </Paper>

          {/* Controls / results */}
          <Stack spacing={3}>
            <Paper variant="outlined" sx={{ p: 3 }}>
              <Stack direction="row" spacing={2}>
                <Button
                  variant="contained"
                  startIcon={<PersonSearchIcon />}
                  disabled={!file || loading}
                  onClick={detect}
                  sx={{ flex: 1 }}
                >
                  {loading ? "Detecting..." : "Detect people"}
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<RestartAltIcon />}
                  onClick={reset}
                  disabled={!file && !raw}
                >
                  Reset
                </Button>
              </Stack>
              {file && (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 2 }}
                >
                  Selected: {file.name} ({(file.size / 1024).toFixed(0)} KB)
                </Typography>
              )}
              {loading && <LinearProgress sx={{ mt: 2, borderRadius: 1 }} />}
              {error && (
                <Alert severity="error" sx={{ mt: 2 }}>
                  {error}
                </Alert>
              )}
            </Paper>

            {raw && (
              <Paper variant="outlined" sx={{ p: 3 }}>
                <Typography variant="h5" gutterBottom>
                  Results
                </Typography>
                <Divider sx={{ mb: 2 }} />
                {detections.length > 0 ? (
                  <Stack spacing={1.5}>
                    <Typography color="text.secondary">
                      {detections.length} detection
                      {detections.length === 1 ? "" : "s"} found
                    </Typography>
                    <Box
                      display="flex"
                      flexWrap="wrap"
                      gap={1}
                      sx={{ mt: 1 }}
                    >
                      {detections.map((d, i) => (
                        <Chip
                          key={i}
                          label={
                            d.confidence != null
                              ? `${d.label} ${(d.confidence * 100).toFixed(
                                  1
                                )}%`
                              : d.label
                          }
                          color={
                            d.label.toLowerCase() === "person"
                              ? "primary"
                              : "default"
                          }
                        />
                      ))}
                    </Box>
                  </Stack>
                ) : (
                  <Typography color="text.secondary" sx={{ mb: 2 }}>
                    No structured detections found. Raw model response below.
                  </Typography>
                )}
                <Box
                  component="pre"
                  sx={{
                    mt: 2,
                    p: 2,
                    bgcolor: "grey.100",
                    borderRadius: 2,
                    overflow: "auto",
                    maxHeight: 260,
                    fontSize: 12,
                  }}
                >
                  {JSON.stringify(raw.results, null, 2)}
                </Box>
              </Paper>
            )}
          </Stack>
        </Box>

        <Box sx={{ mt: 6 }}>
          <Typography variant="h5" gutterBottom>
            Or try a sample image
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            Click any image below to run detection on it instantly.
          </Typography>
          <Box
            display="grid"
            gridTemplateColumns={{
              xs: "repeat(2, 1fr)",
              sm: "repeat(3, 1fr)",
              md: "repeat(5, 1fr)",
            }}
            gap={2}
          >
            {SAMPLES.map((name) => (
              <Card
                key={name}
                variant="outlined"
                sx={{
                  cursor: "pointer",
                  overflow: "hidden",
                  transition: "transform .15s, box-shadow .15s",
                  "&:hover": {
                    transform: "translateY(-4px)",
                    boxShadow: 3,
                  },
                }}
                onClick={() =>
                  onSampleClick(`/samples/${name}`, name)
                }
              >
                <CardMedia
                  component="img"
                  image={`/samples/${name}`}
                  alt={name}
                  sx={{
                    height: 140,
                    objectFit: "cover",
                  }}
                />
              </Card>
            ))}
          </Box>
        </Box>
      </Container>
    </>
  );
}