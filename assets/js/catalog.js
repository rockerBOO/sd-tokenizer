// Tokenizers are pinned to a commit so a later change to a repo can't alter them.
// Several models share one, because their text encoders use the same vocabulary.
// Krea 2, Ideogram and FLUX.2 dev need a login to download, so they use a public
// copy. FLUX.2 dev's is the same file. Krea 2 and Ideogram give the same tokens,
// except for literal <think> and <tool_response> tags.
export const TOKENIZERS = {
	clip: {
		name: "CLIP",
		repo: "openai/clip-vit-large-patch14",
		revision: "32bd64288804d66eefd0ccbe215aa642df71cc41",
		path: "tokenizer.json",
		mb: 2.2,
	},
	t5: {
		name: "T5",
		repo: "google-t5/t5-small",
		revision: "df1b051c49625cf57a3d0d8d3863ed4d13564fe4",
		path: "tokenizer.json",
		mb: 1.4,
	},
	umt5: {
		name: "UMT5",
		repo: "google/umt5-xxl",
		revision: "66cb9e7e85526fe440a945569e42c72fb6cbc0ad",
		path: "tokenizer.json",
		mb: 16.9,
	},
	qwen: {
		name: "Qwen 2.5 / 3",
		repo: "Qwen/Qwen2.5-VL-7B-Instruct",
		revision: "cc594898137f460bfe9f0759e9844b3ce807cfb5",
		path: "tokenizer.json",
		mb: 7.0,
	},
	qwen35: {
		name: "Qwen 3.5",
		repo: "OpenMOSS-Team/MOSS-Image-SFT",
		revision: "f972bd4b4b9e3852133cc5da954d87bc32cd8fb9",
		path: "tokenizer/tokenizer.json",
		mb: 20,
	},
	mistral: {
		name: "Mistral Small 3.1",
		repo: "mistralai/Mistral-Small-3.1-24B-Base-2503",
		revision: "ba6496e3dce1d0bdc93848804b1d4b9d5f3c57bc",
		path: "tokenizer.json",
		mb: 17.1,
	},
	gemma: {
		name: "Gemma 2",
		repo: "Alpha-VLLM/Lumina-Image-2.0",
		revision: "53504abd8178b30685b6c4c7a4cd181ff78b73e9",
		path: "tokenizer/tokenizer.json",
		mb: 17.5,
	},
	llama3: {
		name: "Llama 3",
		repo: "unsloth/Meta-Llama-3.1-8B-Instruct",
		revision: "a2856192dd7c25b842431f39c179a6c2c2f627d1",
		path: "tokenizer.json",
		mb: 17.2,
	},
	aura: {
		name: "AuraFlow",
		repo: "fal/AuraFlow",
		revision: "f16d500f22e8689f10581936c6a453d7c6fe646a",
		path: "tokenizer/tokenizer.json",
		mb: 1.9,
	},
};

// max: prompt tokens that fit, after the start and end tokens the encoder adds.
// null when the model never cuts a prompt off.
// chunk: longer prompts continue in another chunk instead of being cut off.
// template: the model's own instructions are counted against max too.
const CLIP_SOURCE = "CLIP context length 77";
const clipChunk = {
	tokenizer: "clip",
	max: 75,
	chunk: true,
	source: CLIP_SOURCE,
};
const clipCut = { tokenizer: "clip", max: 75, source: CLIP_SOURCE };
const t5 = (length, pipeline) => ({
	tokenizer: "t5",
	max: length - 1, // T5 adds an end token
	source: `diffusers ${pipeline}`,
});
const plain = (tokenizer, max, pipeline) => ({
	tokenizer,
	max,
	source: `diffusers ${pipeline}`,
});
const chat = (tokenizer, max, pipeline) => ({
	tokenizer,
	max,
	template: true,
	source: `diffusers ${pipeline}`,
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
	"SD 1.x / 2.x": "stable-diffusion-v1-5/stable-diffusion-v1-5",
	SDXL: "stabilityai/stable-diffusion-xl-base-1.0",
	"SD 3.5": "stabilityai/stable-diffusion-3.5-large",
	"FLUX.1": "black-forest-labs/FLUX.1-dev",
	"FLUX.2 dev": "black-forest-labs/FLUX.2-dev",
	"FLUX.2 Klein": "black-forest-labs/FLUX.2-klein-4B",
	"FLUX.3 Klein": "black-forest-labs/flux-3-image-klein",
	"Krea 2": "krea/Krea-2-Turbo",
	"Ideogram 4": "ideogram-ai/ideogram-4-fp8",
	"Ideogram 4.6": "ideogram-ai/Ideogram-4.6-dev",
	"MOSS Image": "OpenMOSS-Team/MOSS-Image-SFT",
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
	"LTX-Video": "Lightricks/LTX-Video",
	CogVideoX: "zai-org/CogVideoX-5b",
};

export const MODELS = [
	image("SD 1.x / 2.x", clipChunk),
	image("SDXL", clipChunk),
	image(
		"SD 3.5",
		clipCut,
		t5(256, "stable_diffusion_3/pipeline_stable_diffusion_3.py"),
	),
	image("FLUX.1", clipCut, t5(512, "flux/pipeline_flux.py")),
	image("FLUX.2 dev", chat("mistral", 512, "flux2/pipeline_flux2.py")),
	image("FLUX.2 Klein", chat("qwen", 512, "flux2/pipeline_flux2_klein.py")),
	image("FLUX.3 Klein", {
		tokenizer: "qwen",
		max: 4096,
		template: true,
		source: "github.com/black-forest-labs/flux-3-image-klein text_encoder.py",
	}),
	image("Krea 2", plain("qwen", 512, "krea2/pipeline_krea2.py")),
	image("Ideogram 4", chat("qwen", 2048, "ideogram4/pipeline_ideogram4.py")),
	image("Ideogram 4.6", chat("qwen", 2048, "ideogram4/pipeline_ideogram4.py")),
	image("MOSS Image", {
		tokenizer: "qwen35",
		max: 4096,
		template: true,
		source: "OpenMOSS-Team/MOSS-Image-SFT pipeline_moss_image.py",
	}),
	image("Qwen-Image", plain("qwen", 512, "qwenimage/pipeline_qwenimage.py")),
	image(
		"Qwen-Image 2.1",
		plain("qwen", null, "qwenimage21/pipeline_qwenimage21.py"),
	),
	image("Z-Image", chat("qwen", 512, "z_image/pipeline_z_image.py")),
	image("FIBO 2", chat("qwen", 4096, "bria_fibo2/pipeline_bria_fibo2.py")),
	image("Chroma", t5(512, "chroma/pipeline_chroma.py")),
	image(
		"HiDream I1",
		clipCut,
		t5(128, "hidream_image/pipeline_hidream_image.py"),
		chat("llama3", 128, "hidream_image/pipeline_hidream_image.py"),
	),
	image("Lumina Image 2", chat("gemma", 256, "lumina2/pipeline_lumina2.py")),
	image("Sana", chat("gemma", 300, "sana/pipeline_sana.py")),
	image("AuraFlow", plain("aura", 255, "aura_flow/pipeline_aura_flow.py")),
	image("PixArt Alpha", t5(120, "pixart_alpha/pipeline_pixart_alpha.py")),
	image("PixArt Sigma", t5(300, "pixart_alpha/pipeline_pixart_sigma.py")),
	video("Wan 2", plain("umt5", 511, "wan/pipeline_wan.py")),
	video(
		"HunyuanVideo",
		plain("llama3", 256, "hunyuan_video/pipeline_hunyuan_video.py"),
		clipCut,
	),
	video("LTX-Video", t5(128, "ltx/pipeline_ltx.py")),
	video("CogVideoX", t5(226, "cogvideo/pipeline_cogvideox.py")),
	video("Mochi 1", t5(256, "mochi/pipeline_mochi.py")),
];

export const findModel = (name) =>
	MODELS.find((m) => m.name === name) ?? MODELS[0];
