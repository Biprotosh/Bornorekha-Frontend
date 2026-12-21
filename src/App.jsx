import { useEffect, useMemo, useState } from "react";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export default function App() {
  const [models, setModels] = useState([]);
  const [chunkSizes, setChunkSizes] = useState([]);
  const [selectedChunkSize, setSelectedChunkSize] = useState("");
  const [selectedModel, setSelectedModel] = useState("");

  const [text, setText] = useState("");
  const [loadingModels, setLoadingModels] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;

    async function fetchModels() {
      setLoadingModels(true);
      setError("");

      try {
        const res = await fetch(`${API_BASE_URL}/models`);
        if (!res.ok) {
          throw new Error(`Failed to fetch models (HTTP ${res.status})`);
        }
        const data = await res.json();
        if (!active) return;

        const available = (data.models || []).filter(
          (m) =>
            m &&
            m.available !== false &&
            !String(m.name || m.label || "").toLowerCase().includes("(not in .pkl")
        );

        const derivedChunks =
          Array.isArray(data.chunk_sizes) && data.chunk_sizes.length > 0
            ? [...new Set(data.chunk_sizes.filter((c) => c !== null && c !== undefined))].sort(
                (a, b) => Number(a) - Number(b)
              )
            : [
                ...new Set(
                  available
                    .map((m) => m.chunk_size)
                    .filter((c) => c !== null && c !== undefined)
                ),
              ].sort((a, b) => Number(a) - Number(b));

        setModels(available);
        setChunkSizes(derivedChunks);

        if (derivedChunks.length > 0) {
          const initialChunk = String(derivedChunks[0]);
          setSelectedChunkSize(initialChunk);
          const firstModelInChunk = available.find(
            (m) => String(m.chunk_size) === initialChunk
          );
          setSelectedModel(firstModelInChunk ? firstModelInChunk.id : available[0]?.id || "");
        } else {
          setSelectedChunkSize("");
          setSelectedModel(available[0]?.id || "");
        }
      } catch (err) {
        if (!active) return;
        setError(err.message || "Could not load models from backend.");
      } finally {
        if (active) {
          setLoadingModels(false);
        }
      }
    }

    fetchModels();
    return () => {
      active = false;
    };
  }, []);

  const filteredModels = useMemo(() => {
    if (!selectedChunkSize) return models;
    return models.filter((m) => String(m.chunk_size) === String(selectedChunkSize));
  }, [models, selectedChunkSize]);

  function handleChunkChange(e) {
    const nextChunk = e.target.value;
    setSelectedChunkSize(nextChunk);
    setResult(null);
    setError("");

    const matching = models.filter((m) => String(m.chunk_size) === String(nextChunk));
    setSelectedModel(matching[0]?.id || "");
  }

  function handleModelChange(e) {
    setSelectedModel(e.target.value);
    setResult(null);
    setError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setResult(null);

    const trimmed = text.trim();
    if (trimmed.length < 10) {
      setError("Please enter at least 10 characters of Bengali text.");
      return;
    }

    if (!selectedModel) {
      setError("Please select a model for the chosen chunk size.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        text: trimmed,
        model: selectedModel,
        ...(selectedChunkSize !== "" ? { chunk_size: Number(selectedChunkSize) } : {}),
      };

      const res = await fetch(`${API_BASE_URL}/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || data.error || `Prediction failed (HTTP ${res.status})`);
      }

      setResult(data);
    } catch (err) {
      setError(err.message || "Error running prediction.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">
            Bengali Authorship Attribution
          </h1>
          <p className="text-sm text-slate-400">
            Select a dataset chunk size and model bundle to attribute Bengali passages.
          </p>
        </header>

        <form
          onSubmit={handleSubmit}
          className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="chunk-select"
                className="block text-sm font-medium text-slate-300 mb-1.5"
              >
                Chunk Size
              </label>
              <select
                id="chunk-select"
                value={selectedChunkSize}
                onChange={handleChunkChange}
                disabled={loadingModels || chunkSizes.length === 0}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
              >
                {chunkSizes.length === 0 ? (
                  <option value="">
                    {loadingModels ? "Loading chunks..." : "No chunk sizes available"}
                  </option>
                ) : (
                  chunkSizes.map((size) => (
                    <option key={size} value={String(size)}>
                      {size} Chunks
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="model-select"
                className="block text-sm font-medium text-slate-300 mb-1.5"
              >
                Model
              </label>
              <select
                id="model-select"
                value={selectedModel}
                onChange={handleModelChange}
                disabled={loadingModels || filteredModels.length === 0}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
              >
                {filteredModels.length === 0 ? (
                  <option value="">
                    {loadingModels ? "Loading models..." : "No models for selected chunk"}
                  </option>
                ) : (
                  filteredModels.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="passage-input"
              className="block text-sm font-medium text-slate-300 mb-1.5"
            >
              Bengali Passage
            </label>
            <textarea
              id="passage-input"
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="এখানে বাংলা গদ্য বা পদ্যের অংশ লিখুন..."
              className="w-full rounded-lg bg-slate-950 border border-slate-700 p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <div className="mt-1 flex justify-between text-xs text-slate-400">
              {/* <span>Minimum 300 characters</span> */}
              <span>{text.trim().length} characters</span>
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-950/60 border border-red-800 px-3.5 py-2.5 text-sm text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loadingModels || submitting || !selectedModel}
            className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 font-medium text-sm text-white transition disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Predicting..." : "Predict Author"}
          </button>
        </form>

        {result && (
          <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">
                  Predicted Author
                </p>
                <h2 className="text-xl font-bold text-emerald-400">
                  {result.predicted_author}
                </h2>
              </div>
              <div className="text-right text-xs text-slate-400 space-y-0.5">
                <div>Model: {result.model_name}</div>
                {result.chunk_size != null && <div>Chunk Size: {result.chunk_size}</div>}
                {result.confidence != null && <div>Top Score: {result.confidence}%</div>}
              </div>
            </div>

            {Array.isArray(result.rankings) && result.rankings.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-300">Author Rankings</h3>
                <div className="space-y-1.5">
                  {result.rankings.map((item) => (
                    <div
                      key={item.author}
                      className="flex items-center justify-between text-sm bg-slate-950/80 border border-slate-800/80 rounded-lg px-3 py-2"
                    >
                      <span className="text-slate-200">{item.author}</span>
                      <span className="font-mono text-indigo-300">{item.confidence}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {result.text_stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <div className="bg-slate-950/80 border border-slate-800/80 rounded-lg p-2.5">
                  <div className="text-xs text-slate-400">Words</div>
                  <div className="text-sm font-semibold">{result.text_stats.word_count}</div>
                </div>
                <div className="bg-slate-950/80 border border-slate-800/80 rounded-lg p-2.5">
                  <div className="text-xs text-slate-400">Characters</div>
                  <div className="text-sm font-semibold">{result.text_stats.char_count}</div>
                </div>
                <div className="bg-slate-950/80 border border-slate-800/80 rounded-lg p-2.5">
                  <div className="text-xs text-slate-400">Sentences</div>
                  <div className="text-sm font-semibold">
                    {result.text_stats.sentence_count}
                  </div>
                </div>
                <div className="bg-slate-950/80 border border-slate-800/80 rounded-lg p-2.5">
                  <div className="text-xs text-slate-400">Paragraphs</div>
                  <div className="text-sm font-semibold">
                    {result.text_stats.paragraph_count}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}