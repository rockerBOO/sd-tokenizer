// Tokenizers are pinned to a commit so a later change to a repo can't alter them.
// Several models share one, because their text encoders use the same vocabulary.
// Krea 2, Ideogram and FLUX.2 dev need a login to download, so they use a public
// copy. FLUX.2 dev's is the same file. Krea 2 and Ideogram give the same tokens,
// except for literal <think> and <tool_response> tags.
export const TOKENIZERS = {
	clip: {
		repo: "openai/clip-vit-large-patch14",
		revision: "32bd64288804d66eefd0ccbe215aa642df71cc41",
		path: "tokenizer.json",
		mb: 2.2,
	},
	t5: {
		repo: "google-t5/t5-small",
		revision: "df1b051c49625cf57a3d0d8d3863ed4d13564fe4",
		path: "tokenizer.json",
		mb: 1.4,
	},
	umt5: {
		repo: "google/umt5-xxl",
		revision: "66cb9e7e85526fe440a945569e42c72fb6cbc0ad",
		path: "tokenizer.json",
		mb: 16.9,
	},
	qwen: {
		repo: "Qwen/Qwen2.5-VL-7B-Instruct",
		revision: "cc594898137f460bfe9f0759e9844b3ce807cfb5",
		path: "tokenizer.json",
		mb: 7.0,
	},
	qwen35: {
		repo: "OpenMOSS-Team/MOSS-Image-SFT",
		revision: "f972bd4b4b9e3852133cc5da954d87bc32cd8fb9",
		path: "tokenizer/tokenizer.json",
		mb: 20,
	},
	mistral: {
		repo: "mistralai/Mistral-Small-3.1-24B-Base-2503",
		revision: "ba6496e3dce1d0bdc93848804b1d4b9d5f3c57bc",
		path: "tokenizer.json",
		mb: 17.1,
	},
	gemma: {
		repo: "Alpha-VLLM/Lumina-Image-2.0",
		revision: "53504abd8178b30685b6c4c7a4cd181ff78b73e9",
		path: "tokenizer/tokenizer.json",
		mb: 17.5,
	},
	llama3: {
		repo: "unsloth/Meta-Llama-3.1-8B-Instruct",
		revision: "a2856192dd7c25b842431f39c179a6c2c2f627d1",
		path: "tokenizer.json",
		mb: 17.2,
	},
	aura: {
		repo: "fal/AuraFlow",
		revision: "f16d500f22e8689f10581936c6a453d7c6fe646a",
		path: "tokenizer/tokenizer.json",
		mb: 1.9,
	},
	gemma4: {
		repo: "google/gemma-4-12B-it",
		revision: "43c9d014b231474fa7212dbb48a762566c2b255d",
		path: "tokenizer.json",
		mb: 32.2,
	},
};

// The text encoders models read prompts with, and the tokenizer each one uses.
const TEXT_ENCODERS = {
	"clip-l": {
		name: "CLIP ViT-L",
		repo: "openai/clip-vit-large-patch14",
		tokenizer: "clip",
	},
	"clip-h": {
		name: "OpenCLIP ViT-H",
		repo: "laion/CLIP-ViT-H-14-laion2B-s32B-b79K",
		tokenizer: "clip",
	},
	"clip-g": {
		name: "OpenCLIP ViT-bigG",
		repo: "laion/CLIP-ViT-bigG-14-laion2B-39B-b160k",
		tokenizer: "clip",
	},
	"t5-xxl": {
		name: "T5 v1.1 XXL",
		repo: "google/t5-v1_1-xxl",
		tokenizer: "t5",
	},
	"umt5-xxl": { name: "UMT5-XXL", repo: "google/umt5-xxl", tokenizer: "umt5" },
	"pile-t5-xl": {
		name: "Pile-T5-XL",
		repo: "EleutherAI/pile-t5-xl",
		tokenizer: "aura",
	},
	"qwen2.5-vl-7b": {
		name: "Qwen2.5-VL-7B",
		repo: "Qwen/Qwen2.5-VL-7B-Instruct",
		tokenizer: "qwen",
	},
	"qwen3-4b": { name: "Qwen3-4B", repo: "Qwen/Qwen3-4B", tokenizer: "qwen" },
	"qwen3-8b": { name: "Qwen3-8B", repo: "Qwen/Qwen3-8B", tokenizer: "qwen" },
	"qwen3-vl-4b": {
		name: "Qwen3-VL-4B",
		repo: "Qwen/Qwen3-VL-4B-Instruct",
		tokenizer: "qwen",
	},
	"qwen3-vl-8b": {
		name: "Qwen3-VL-8B",
		repo: "Qwen/Qwen3-VL-8B-Instruct",
		tokenizer: "qwen",
	},
	"qwen3-vl-32b": {
		name: "Qwen3-VL-32B",
		repo: "Qwen/Qwen3-VL-32B-Instruct",
		tokenizer: "qwen",
	},
	"qwen3.5-9b": {
		name: "Qwen3.5-9B",
		repo: "Qwen/Qwen3.5-9B",
		tokenizer: "qwen35",
	},
	"mistral-small-24b": {
		name: "Mistral Small 3.2 24B",
		repo: "mistralai/Mistral-Small-3.2-24B-Instruct-2506",
		tokenizer: "mistral",
	},
	"gemma2-2b": {
		name: "Gemma 2 2B",
		repo: "google/gemma-2-2b",
		tokenizer: "gemma",
	},
	"gemma2-2b-it": {
		name: "Gemma 2 2B Instruct",
		repo: "google/gemma-2-2b-it",
		tokenizer: "gemma",
	},
	"gemma4-12b": {
		name: "Gemma 4 12B",
		repo: "google/gemma-4-12B-it",
		tokenizer: "gemma4",
	},
	"llama3.1-8b": {
		name: "Llama 3.1 8B",
		repo: "meta-llama/Llama-3.1-8B-Instruct",
		tokenizer: "llama3",
	},
	"llava-llama3-8b": {
		name: "LLaVA Llama 3 8B",
		repo: "xtuner/llava-llama-3-8b-v1_1-transformers",
		tokenizer: "llama3",
	},
};

// max: prompt tokens that fit, after the start and end tokens the encoder adds.
// null when the model never cuts a prompt off.
// chunk: longer prompts continue in another chunk instead of being cut off.
// total and instructions: the model wraps the prompt in its own instructions, which use
// some of its total. max is what they leave.
//
// `names` are keys of TEXT_ENCODERS that share a tokenizer: one, or a list when they
// are used together, or { version: key } when each version of the model has its own.
function encoder(names, limits) {
	const textEncoders =
		typeof names === "string" || Array.isArray(names)
			? [names].flat().map((key) => TEXT_ENCODERS[key])
			: Object.entries(names).map(([version, key]) => ({
					...TEXT_ENCODERS[key],
					version,
				}));
	return { tokenizer: textEncoders[0].tokenizer, textEncoders, ...limits };
}
const CLIP_SOURCE = "CLIP context length 77";
const clipChunk = (names) =>
	encoder(names, { max: 75, chunk: true, source: CLIP_SOURCE });
const clipCut = (names) => encoder(names, { max: 75, source: CLIP_SOURCE });
const t5 = (length, pipeline) =>
	encoder("t5-xxl", {
		max: length - 1, // T5 adds an end token
		source: `diffusers ${pipeline}`,
	});
const plain = (names, max, pipeline) =>
	encoder(names, { max, source: `diffusers ${pipeline}` });
const chat = (names, total, instructions, source) =>
	encoder(names, {
		max: total - instructions,
		total,
		instructions,
		source: source.includes(" ") ? source : `diffusers ${source}`,
	});
const image = (name, ...encoders) => ({
	name,
	repo: MODEL_REPOS[name],
	kind: "Image",
	encoders,
});
const video = (name, ...encoders) => ({
	name,
	repo: MODEL_REPOS[name],
	kind: "Video",
	encoders,
});

// Where each model's name links to. Mochi 1's official repo is no longer public.
const MODEL_REPOS = {
	"Stable Diffusion 1.x / 2.x": "stable-diffusion-v1-5/stable-diffusion-v1-5",
	"Stable Diffusion XL": "stabilityai/stable-diffusion-xl-base-1.0",
	"Stable Diffusion 3.5": "stabilityai/stable-diffusion-3.5-large",
	"FLUX.1": "black-forest-labs/FLUX.1-dev",
	"FLUX.2 dev": "black-forest-labs/FLUX.2-dev",
	"FLUX.2 Klein": "black-forest-labs/FLUX.2-klein-4B",
	"FLUX.3 Klein": "black-forest-labs/flux-3-image-klein",
	"Krea 2": "krea/Krea-2-Turbo",
	"Ideogram 4": "ideogram-ai/ideogram-4-fp8",
	"Ideogram 4.6": "ideogram-ai/Ideogram-4.6-dev",
	"MOSS Image": "OpenMOSS-Team/MOSS-Image-SFT",
	"MiniMax H3 Image": "MiniMaxAI/MiniMax-H3-Image",
	"Qwen-Image": "Qwen/Qwen-Image",
	"Qwen-Image 2.1": "Qwen/Qwen-Image-2.1",
	"Z-Image": "Tongyi-MAI/Z-Image-Turbo",
	"FIBO 2": "briaai/Fibo-2.0-dev",
	Chroma: "lodestones/Chroma1-HD",
	"HiDream I1": "HiDream-ai/HiDream-I1-Full",
	"Lumina Image 2": "Alpha-VLLM/Lumina-Image-2.0",
	Sana: "Efficient-Large-Model/Sana_1600M_1024px",
	AuraFlow: "fal/AuraFlow",
	"PixArt Alpha": "PixArt-alpha/PixArt-XL-2-1024-MS",
	"PixArt Sigma": "PixArt-alpha/PixArt-Sigma-XL-2-1024-MS",
	"Wan 2": "Wan-AI/Wan2.2-T2V-A14B",
	HunyuanVideo: "tencent/HunyuanVideo",
	"LTX-2.5": "Lightricks/LTX-2.5",
	"LTX-Video": "Lightricks/LTX-Video",
	CogVideoX: "zai-org/CogVideoX-5b",
};

// Shown in alphabetical order, whatever the order here.
export const MODELS = [
	image(
		"Stable Diffusion 1.x / 2.x",
		clipChunk({ "1.x": "clip-l", "2.x": "clip-h" }),
	),
	image("Stable Diffusion XL", clipChunk(["clip-l", "clip-g"])),
	image(
		"Stable Diffusion 3.5",
		clipCut(["clip-l", "clip-g"]),
		t5(256, "stable_diffusion_3/pipeline_stable_diffusion_3.py"),
	),
	image("FLUX.1", clipCut("clip-l"), t5(512, "flux/pipeline_flux.py")),
	image(
		"FLUX.2 dev",
		chat("mistral-small-24b", 512, 32, "flux2/pipeline_flux2.py"),
	),
	image(
		"FLUX.2 Klein",
		chat(
			{ "4B": "qwen3-4b", "9B": "qwen3-8b" },
			512,
			3,
			"flux2/pipeline_flux2_klein.py",
		),
	),
	image(
		"FLUX.3 Klein",
		chat(
			"qwen3-vl-4b",
			4096,
			3,
			"github.com/black-forest-labs/flux-3-image-klein text_encoder.py",
		),
	),
	image("Krea 2", plain("qwen3-vl-4b", 507, "krea2/pipeline_krea2.py")),
	image(
		"Ideogram 4",
		chat("qwen3-vl-8b", 2048, 8, "ideogram4/pipeline_ideogram4.py"),
	),
	image(
		"Ideogram 4.6",
		chat("qwen3-vl-8b", 2048, 8, "ideogram4/pipeline_ideogram4.py"),
	),
	image(
		"MOSS Image",
		chat(
			"qwen3.5-9b",
			4096,
			3,
			"OpenMOSS-Team/MOSS-Image-SFT pipeline_moss_image.py",
		),
	),
	image(
		"MiniMax H3 Image",
		encoder("qwen3-vl-32b", {
			max: 4096,
			source: "MiniMaxAI/MiniMax-H3-Image README.md",
		}),
	),
	image(
		"Qwen-Image",
		plain("qwen2.5-vl-7b", 512, "qwenimage/pipeline_qwenimage.py"),
	),
	image(
		"Qwen-Image 2.1",
		plain("qwen3-vl-8b", null, "qwenimage21/pipeline_qwenimage21.py"),
	),
	image("Z-Image", chat("qwen3-4b", 512, 3, "z_image/pipeline_z_image.py")),
	image(
		"FIBO 2",
		chat("qwen3-vl-4b", 4096, 3, "bria_fibo2/pipeline_bria_fibo2.py"),
	),
	image("Chroma", t5(512, "chroma/pipeline_chroma.py")),
	image(
		"HiDream I1",
		clipCut(["clip-l", "clip-g"]),
		t5(128, "hidream_image/pipeline_hidream_image.py"),
		plain("llama3.1-8b", 127, "hidream_image/pipeline_hidream_image.py"),
	),
	image(
		"Lumina Image 2",
		chat("gemma2-2b", 256, 31, "lumina2/pipeline_lumina2.py"),
	),
	image("Sana", plain("gemma2-2b-it", 299, "sana/pipeline_sana.py")),
	image(
		"AuraFlow",
		plain("pile-t5-xl", 255, "aura_flow/pipeline_aura_flow.py"),
	),
	image("PixArt Alpha", t5(120, "pixart_alpha/pipeline_pixart_alpha.py")),
	image("PixArt Sigma", t5(300, "pixart_alpha/pipeline_pixart_sigma.py")),
	video("Wan 2", plain("umt5-xxl", 511, "wan/pipeline_wan.py")),
	video(
		"HunyuanVideo",
		plain("llava-llama3-8b", 256, "hunyuan_video/pipeline_hunyuan_video.py"),
		clipCut("clip-l"),
	),
	video("LTX-2.5", plain("gemma4-12b", 1024, "ltx2/pipeline_ltx2.py")),
	video("LTX-Video", t5(128, "ltx/pipeline_ltx.py")),
	video("CogVideoX", t5(226, "cogvideo/pipeline_cogvideox.py")),
	video("Mochi 1", t5(256, "mochi/pipeline_mochi.py")),
].sort((a, b) => a.name.localeCompare(b.name, "en"));

const DEFAULT_MODEL = "Stable Diffusion 1.x / 2.x";

export const findModel = (name) =>
	MODELS.find((m) => m.name === name) ??
	MODELS.find((m) => m.name === DEFAULT_MODEL);
