const faceImageInput = document.getElementById("face-image");
const openCropButton = document.getElementById("open-crop");
const cropModal = document.getElementById("crop-modal");
const cropCanvas = document.getElementById("crop-canvas");
const cropHandles = document.getElementById("crop-handles");
const applyCropButton = document.getElementById("apply-crop");
const cancelCropButton = document.getElementById("cancel-crop");
const imageCropDialog = document.getElementById("image-crop-dialog");
const cropViewport = document.getElementById("crop-viewport");
const cropImage = document.getElementById("crop-image");
const cropError = document.getElementById("crop-error");
const cropRatioStatus = document.getElementById("crop-ratio-status");
const cropWidthInput = document.getElementById("crop-width");
const cropWidthValue = document.getElementById("crop-width-value");
const cropHeightInput = document.getElementById("crop-height");
const cropHeightValue = document.getElementById("crop-height-value");
const cropAspectLockInput = document.getElementById("crop-aspect-lock");
const cropZoomInput = document.getElementById("crop-zoom");
const cropZoomValue = document.getElementById("crop-zoom-value");
const cropResizeHandles = document.querySelectorAll("[data-crop-handle]");
const applyImageCropButton = document.getElementById("apply-image-crop");
const cancelImageCropButton = document.getElementById("cancel-image-crop");
const imagePreview = document.getElementById("image-preview");
const startCameraButton = document.getElementById("start-camera-button");
const captureButton = document.getElementById("capture-button");
const manualCaptureButton = document.getElementById("manual-capture-button");
const stopCameraButton = document.getElementById("stop-camera-button");
const cameraScreen = document.getElementById("camera-screen");
const cameraPreview = document.getElementById("camera-preview");
const captureCanvas = document.getElementById("capture-canvas");
const cameraMessage = document.getElementById("camera-message");
const cameraFlipFixInput = document.getElementById("camera-flip-fix");
const cameraDirection = document.getElementById("camera-direction");
const cameraScanStatus = document.getElementById("camera-scan-status");
const cameraScanSteps = document.getElementById("camera-scan-steps");
const cameraScanProgressBar = document.getElementById("camera-scan-progress-bar");
const scanAudioEnableButton = document.getElementById("scan-audio-enable");
const requestTextInput = document.getElementById("request-text");
const chatSimulationRequestKey = "meylon-chat-simulation-request";
const chatDetailKeywords = {
  "shorten-face": ["面長", "顔が長", "縦長"], "slim-cheeks": ["頬", "ほほ", "頬骨", "ほっそり"], "soften-jaw": ["エラ"], "shorten-chin": ["顎先", "あご先", "顎を短"], "sharpen-jawline": ["フェイスライン", "輪郭", "シャープ"],
  "open-eyes": ["ぱっちり", "目を大き", "目元を大き"], "raise-eye-corners": ["目尻を上", "つり目", "上向きの目"], "soften-eye-corners": ["たれ目", "目尻をやわらか"], "balance-eyes": ["目の左右差", "左右の目"], "emphasize-under-eye": ["涙袋"],
  "straighten-nose": ["鼻筋", "鼻を高", "鼻筋を通"], "slim-nose-wings": ["小鼻", "鼻翼"], "refine-nose-tip": ["鼻先", "鼻を細"],
  "lift-mouth-corners": ["口角"], "fuller-lips": ["唇", "リップ"], "soften-mouth": ["口元を控え", "口元を小さ"], "round-forehead": ["おでこに丸み", "額に丸み"], "smooth-forehead": ["おでこの凹凸", "額の凹凸"],
  "balance-face-length": ["顔の縦横比", "顔全体のバランス"], "center-face": ["顔の中心", "中心のずれ", "左右非対称"], "balance-cheekbones": ["頬骨"], "soften-face-outline": ["輪郭の角", "輪郭をやわらか"],
  "balance-brows": ["眉の左右差"], "lower-brow-distance": ["眉と目の距離"], "brighten-eyes": ["目元を明る", "明るい目元"], "reduce-eye-fatigue": ["疲れた目元", "目元の疲れ"],
  "smooth-skin": ["肌をなめらか", "肌の質感をなめらか"], "natural-skin-texture": ["肌の質感を残", "自然な肌"], "reduce-shine": ["テカリ"], "soften-shadows": ["顔の影"],
  "hair-removal-after": ["脱毛後"], "reduce-facial-hair-shadow": ["産毛", "ひげの影"], "even-skin-tone": ["色むら", "肌の色を均一"], "reduce-redness": ["赤み"], "bright-clear-skin": ["明るく清潔", "透明感"]
};
function checkDetailsFromChat(text) {
  const normalized = String(text || "").replace(/\s+/g, "");
  if (!normalized) return;
  document.querySelectorAll('input[name="detail-option"]').forEach((field) => {
    const keywords = chatDetailKeywords[field.value] || [];
    if (keywords.some((keyword) => normalized.includes(keyword))) field.checked = true;
  });
}
function applyChatSimulationRequest() {
  if (!requestTextInput) return;
  try {
    if (new URLSearchParams(window.location.search).has("chatText")) window.history?.replaceState?.({}, "", `${window.location.pathname}${window.location.hash}`);
    const uid=window.AppAuth?.uid;
    if(!uid)return;
    const key=`${chatSimulationRequestKey}:${encodeURIComponent(uid)}`;
    const raw = sessionStorage.getItem(key) || "null";
    let saved = JSON.parse(raw);
    if (!saved?.text) return;
    requestTextInput.value = saved.text;
    requestTextInput.dispatchEvent(new Event("input", { bubbles: true }));
    checkDetailsFromChat([saved.text, saved.sourceText, saved.userText].filter(Boolean).join("\n"));
    sessionStorage.removeItem(key);
    localStorage.removeItem(chatSimulationRequestKey);
    sessionStorage.removeItem(chatSimulationRequestKey);
    if (new URLSearchParams(window.location.search).has("chatText")) {
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history?.replaceState?.({}, "", cleanUrl);
    }
  } catch {}
}
window.addEventListener("app-authorized", () => window.setTimeout(applyChatSimulationRequest, 0));
if(window.AppAuth?.uid)applyChatSimulationRequest();
const genderSelect = document.getElementById("gender-select");
const genderRadios = [...document.querySelectorAll('input[name="gender-choice"]')];
genderRadios.forEach((radio) => {
  radio.addEventListener("change", () => {
    genderSelect.value = radio.value;
    genderSelect.dispatchEvent(new Event("change", { bubbles: true }));
  });
});

document.querySelectorAll(".detail-options-group").forEach((group) => {
  const heading = group.querySelector("h3");
  if (!heading) return;
  const details = document.createElement("details");
  details.className = "detail-options-group detail-options-collapsible";
  const summary = document.createElement("summary");
  summary.textContent = heading.textContent;
  details.append(summary);
  [...group.children].filter((child) => child !== heading).forEach((child) => details.append(child));
  group.replaceWith(details);
});
const styleSelect = document.getElementById("style-select");
const styleCustomInput = document.getElementById("style-custom");
const eyeSelect = document.getElementById("eye-select");
const eyeCustomInput = document.getElementById("eye-custom");
const noseSelect = document.getElementById("nose-select");
const noseCustomInput = document.getElementById("nose-custom");
const faceSelect = document.getElementById("face-select");
const faceCustomInput = document.getElementById("face-custom");
const mouthSelect = document.getElementById("mouth-select");
const mouthCustomInput = document.getElementById("mouth-custom");
const foreheadSelect = document.getElementById("forehead-select");
const foreheadCustomInput = document.getElementById("forehead-custom");
const changeStrengthInput = document.getElementById("change-strength");
const changeStrengthValue = document.getElementById("change-strength-value");
const imageEngineInput = document.getElementById("image-engine");
const regionInput = document.getElementById("region-input");
const budgetInput = document.getElementById("budget-select");
const downtimeInput = document.getElementById("downtime-select");
const clinicPriorityInput = document.getElementById("clinic-priority");
const priorityInput = document.getElementById("priority");
const simulateButton = document.getElementById("simulate-button");
const simulationUsage = document.getElementById("simulation-usage");
const simulationStatus = document.getElementById("simulation-status");
const simulationProgress = document.getElementById("simulation-progress");
const simulationError = document.getElementById("simulation-error");
const simulationTopupDialog = document.getElementById("simulation-topup-dialog");
const simulationTopupAddButton = document.getElementById("simulation-topup-add");
const simulationTopupCloseButton = document.getElementById("simulation-topup-close");
const simulationTopupLaterButton = document.getElementById("simulation-topup-later");
const simulationTopupStatus = document.getElementById("simulation-topup-status");
const capturePanel = document.querySelector(".capture-panel");
const conditionsPanel = document.querySelector(".conditions-panel");
const toConditionsButton = document.getElementById("to-conditions-button");
const backToCaptureButton = document.getElementById("back-to-capture-button");
const stepIndicators = [...document.querySelectorAll("[data-step-indicator]")];
const saveButton = document.getElementById("save-button");
const clearHistoryButton = document.getElementById("clear-history-button");
const emptyResult = document.getElementById("empty-result");
const resultContent = document.getElementById("result-content");
const resultPanel = document.getElementById("result-panel");
const beforeImage = document.getElementById("before-image");
const afterImage = document.getElementById("after-image");
const comparisonPanel = document.querySelector(".comparison");
const scanPanel = document.getElementById("scan-panel");
const scanSteps = document.getElementById("scan-steps");
const analysisText = document.getElementById("analysis-text");
const hospitalList = document.getElementById("hospital-list");
const historyList = document.getElementById("history-list");
const faceScorePanel = document.getElementById("face-score-panel");
const beforeScoreValue = document.getElementById("before-score");
const beforeScoreLabel = document.getElementById("before-score-label");
const afterScoreValue = document.getElementById("after-score");
const afterScoreLabel = document.getElementById("after-score-label");
const scoreDelta = document.getElementById("score-delta");

let selectedImageData = "";
let cropState = null;
let latestResult = null;
let cameraStream = null;
let analyzedImageData = "";
let latestFaceAnalysis = null;
let guidedScan = null;
let guidedScanTimer = null;
let guidedScanBusy = false;
let privacyGeneration = 0;
let cropperInstance = null;
openCropButton.hidden = true;

function isPaidPlan() {
  const policy = window.PlanPolicy?.getPlanContext?.()?.policy;
  return Boolean(policy?.directions?.length > 1);
}
function setSimulationStep(step) {
  stepIndicators.forEach((item) => item.classList.toggle("is-active", item.dataset.stepIndicator === step));
}

function setSimulationStatus(message) {
  if (simulationStatus) simulationStatus.textContent = message || "";
  simulationError?.classList.add("hidden");
}
async function refreshSimulationUsage() {
  if (!simulationUsage) return;
  try {
    const data = await window.PlanPolicy?.getServerUsage?.();
    if (!data) return;
    const used = Math.max(0, Number(data.usage?.simulations) || 0);
    const limit = Number(data.policy?.simulationLimit ?? data.limit);
    const bonus = Math.max(0, Number(data.usage?.bonusSimulations) || 0);
    if (!Number.isFinite(limit)) {
      simulationUsage.textContent = "シミュレーションの残り回数：無制限";
      return;
    }
    const includedRemaining = Math.max(0, limit - used);
    const totalRemaining = includedRemaining + bonus;
    simulationUsage.textContent = bonus
      ? `シミュレーションの残り回数：${totalRemaining}回（通常${includedRemaining}回・追加購入分${bonus}回）`
      : `シミュレーションの残り回数：${includedRemaining}回`;
  } catch {
    simulationUsage.textContent = "シミュレーションの残り回数を取得できませんでした。";
  }
}
function getSimulationDirections() {
  const configured = window.PlanPolicy?.getPlanContext?.()?.policy?.directions;
  return Array.isArray(configured) && configured.length ? configured : ["front"];
}
function setSimulationProgress(completed, total = getSimulationDirections().length) {
  const safeCompleted = Math.max(0, Math.min(total, completed));
  const percentage = Math.round((safeCompleted / total) * 100);
  const text = safeCompleted >= total ? "" : `処理の目安 ${percentage}%（${safeCompleted}/${total}方向を処理）`;
  if (simulationProgress) {
    simulationProgress.hidden = safeCompleted >= total;
    simulationProgress.textContent = text;
  }
  document.querySelectorAll(".after-generation-progress").forEach((element) => {
    element.hidden = safeCompleted >= total;
    element.textContent = text;
  });
}

function showSimulationError(message) {
  if (!simulationError) return;
  simulationError.textContent = message;
  simulationError.classList.remove("hidden");
}
function showSimulationTopupDialog() {
  if (!simulationTopupDialog) return;
  if (simulationTopupStatus) simulationTopupStatus.textContent = "";
  if (simulationTopupAddButton) {
    simulationTopupAddButton.disabled = false;
    simulationTopupAddButton.textContent = "15回追加（¥580）";
  }
  if (typeof simulationTopupDialog.showModal === "function" && !simulationTopupDialog.open) simulationTopupDialog.showModal();
  else simulationTopupDialog.setAttribute("open", "");
}
function closeSimulationTopupDialog() {
  if (!simulationTopupDialog) return;
  if (typeof simulationTopupDialog.close === "function" && simulationTopupDialog.open) simulationTopupDialog.close();
  else simulationTopupDialog.removeAttribute("open");
}
function setInputStep(step, { focus = true } = {}) {
  // Keep the selected/scanned photo visible while the user enters preferences.
  // Only the result step replaces the input workspace entirely.
  capturePanel?.classList.toggle("step-hidden", step === "result");
  conditionsPanel?.classList.toggle("step-hidden", step === "capture" || step === "result");
  setSimulationStep(step);
  if (!focus) return;
  const heading = document.getElementById(step === "capture" ? "capture-title" : "input-title");
  window.requestAnimationFrame(() => {
    heading?.scrollIntoView({ behavior: "smooth", block: "start" });
    heading?.focus?.({ preventScroll: true });
  });
}

toConditionsButton?.addEventListener("click", () => {
  if (!selectedImageData) {
    cameraMessage.textContent = "顔画像を選択するか、カメラで撮影してから次へ進んでください。";
    faceImageInput.focus();
    return;
  }
  setInputStep("conditions");
});
backToCaptureButton?.addEventListener("click", () => setInputStep("capture"));

function escapeText(value) {
  const text = String(value ?? "");
  return text.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function scrollToSimulationResult(target = resultPanel, block = "start") {
  if (!target) return;
  window.requestAnimationFrame(() => target.scrollIntoView({ behavior: "smooth", block }));
}

changeStrengthInput.addEventListener("input", updateStrengthValue);
updateStrengthValue();
syncCameraPreviewFlip();
cameraFlipFixInput?.addEventListener("change", syncCameraPreviewFlip);

function syncCameraPreviewFlip() {
  cameraPreview.classList.toggle("is-flipped", Boolean(cameraFlipFixInput?.checked));
}
function updateStrengthValue() {
  changeStrengthValue.textContent = `${changeStrengthInput.value}%`;
}

const hospitals = window.CLINIC_DATA || [];
const optionLabels = {
  style: {
    none: "雰囲気は変更しない",
    kawaii: "かわいい系",
    cool: "クール系",
    korean: "韓国アイドル風",
    doll: "ドール系",
    natural: "ナチュラル美人"
  },
  eye: {
    none: "目元は変更しない",
    wide: "ぱっちり二重",
    cat: "切れ長・猫目",
    soft: "やさしいたれ目",
    natural: "自然な目元"
  },
  nose: {
    none: "鼻は変更しない",
    high: "鼻筋を高く",
    small: "小鼻を小さく",
    sharp: "鼻先をシャープに",
    natural: "自然な鼻"
  },
  face: {
    none: "輪郭は変更しない",
    vline: "Vライン小顔",
    oval: "卵型フェイス",
    sharp: "シャープな輪郭",
    natural: "自然な輪郭"
  },
  mouth: {
    none: "口元は変更しない",
    full: "ふっくらした唇",
    small: "小さめの口元",
    smile: "口角を上げる",
    natural: "自然な口元"
  },
  forehead: {
    none: "おでこは変更しない",
    round: "丸みのあるおでこ",
    smooth: "なめらかなおでこ",
    balanced: "顔全体と自然に調整",
    natural: "自然なおでこ"
  }
};

const priorityLabels = {
  natural: "自然さを重視",
  balance: "顔全体のバランスを重視",
  visible: "変化を分かりやすく",
  parts: "希望パーツを強く反映"
};

const genderLabels = {
  male: "男性",
  female: "女性"
};

faceImageInput.addEventListener("change", () => {
  const file = faceImageInput.files[0];

  if (!file) {
    selectedImageData = "";
    openCropButton.hidden = true;
    openCropButton.disabled = true;
    imagePreview.innerHTML = "<span>画像を選択するとプレビューが表示されます</span>";
    return;
  }

  const reader = new FileReader();
  const imageGeneration = privacyGeneration;
  reader.addEventListener("load", () => {
    if (imageGeneration !== privacyGeneration) return;
    setSelectedImage(reader.result);
    openCropButton.hidden = false;
    openCropButton.disabled = false;
  });
  reader.readAsDataURL(file);
});

function openImageCrop(imageData, imageGeneration) {
  cropError.classList.add("hidden");
  if (imageGeneration !== privacyGeneration || typeof Cropper !== "function") return;
  if (cropperInstance) cropperInstance.destroy();
  cropImage.src = imageData;
  cropImage.onload = () => {
    if (imageGeneration !== privacyGeneration) return;
    imageCropDialog.showModal();
    cropperInstance = new Cropper(cropImage, {
      viewMode: 1,
      dragMode: "move",
      autoCropArea: 0.82,
      responsive: true,
      restore: false,
      guides: true,
      center: true,
      highlight: true,
      cropBoxMovable: true,
      cropBoxResizable: true,
      toggleDragModeOnDblclick: false
    });
  };
  cropImage.onerror = () => {
    if (imageGeneration !== privacyGeneration) return;
    faceImageInput.value = "";
    alert("この画像を開けませんでした。別の画像を選択してください。");
  };
}

function fitCropViewportToImage(reset = false) {
  if (!cropImage.naturalWidth || !cropImage.naturalHeight) return;
  const previousWidthRatio = cropMaxWidth ? cropFrameWidth / cropMaxWidth : 1;
  const previousHeightRatio = cropMaxHeight ? cropFrameHeight / cropMaxHeight : 1;
  const aspectRatio = cropImage.naturalWidth / cropImage.naturalHeight;
  const maxWidth = Math.min(cropViewport.parentElement.clientWidth, 560);
  const maxHeight = Math.min(window.innerHeight * 0.55, 460);
  cropMaxWidth = maxWidth;
  cropMaxHeight = maxHeight;

  if (reset || !cropFrameWidth || !cropFrameHeight) {
    cropFrameWidth = Math.min(maxWidth, maxHeight * aspectRatio);
    cropFrameHeight = cropFrameWidth / aspectRatio;
  } else {
    cropFrameWidth = maxWidth * previousWidthRatio;
    cropFrameHeight = maxHeight * previousHeightRatio;
    if (cropAspectLockInput.checked) {
      const lockedRatio = cropFrameWidth / cropFrameHeight;
      const fitScale = Math.min(1, maxWidth / cropFrameWidth, maxHeight / cropFrameHeight);
      cropFrameWidth *= fitScale;
      cropFrameHeight = cropFrameWidth / lockedRatio;
    }
  }

  cropViewport.style.width = `${cropFrameWidth}px`;
  cropViewport.style.height = `${cropFrameHeight}px`;
  syncCropFrameControls();
}

function syncCropFrameControls() {
  cropWidthInput.value = String(Math.round((cropFrameWidth / cropMaxWidth) * 100));
  cropHeightInput.value = String(Math.round((cropFrameHeight / cropMaxHeight) * 100));
  cropWidthValue.value = `${cropWidthInput.value}%`;
  cropHeightValue.value = `${cropHeightInput.value}%`;
}

function resizeCropFrame(changedDimension) {
  let width = cropMaxWidth * Number(cropWidthInput.value) / 100;
  let height = cropMaxHeight * Number(cropHeightInput.value) / 100;

  if (cropAspectLockInput.checked) {
    const lockedRatio = cropFrameWidth / cropFrameHeight;
    if (changedDimension === "width") {
      height = width / lockedRatio;
    } else {
      width = height * lockedRatio;
    }
    const fitScale = Math.min(1, cropMaxWidth / width, cropMaxHeight / height);
    width *= fitScale;
    height *= fitScale;
  }

  setCropFrameSize(width, height);
}

function setCropFrameSize(width, height) {
  cropFrameWidth = Math.max(1, Math.min(cropMaxWidth, width));
  cropFrameHeight = Math.max(1, Math.min(cropMaxHeight, height));
  cropViewport.style.width = `${cropFrameWidth}px`;
  cropViewport.style.height = `${cropFrameHeight}px`;
  syncCropFrameControls();
  updateCropImagePosition();
}

function resizeCropFrameFromHandle(direction, deltaX, deltaY, startWidth, startHeight) {
  const horizontalDirection = direction.includes("e") ? 1 : direction.includes("w") ? -1 : 0;
  const verticalDirection = direction.includes("s") ? 1 : direction.includes("n") ? -1 : 0;
  let width = startWidth + deltaX * horizontalDirection;
  let height = startHeight + deltaY * verticalDirection;
  const parentWidth = cropViewport.parentElement?.clientWidth || cropMaxWidth;
  const startLeft = cropResizeDrag?.startLeft ?? cropViewport.offsetLeft;

  if (cropAspectLockInput.checked) {
    const ratio = startWidth / startHeight;
    if (horizontalDirection) height = width / ratio;
    else if (verticalDirection) width = height * ratio;
  }

  width = Math.max(80, width);
  height = Math.max(80, height);
  if (horizontalDirection > 0) width = Math.min(width, parentWidth - startLeft);
  if (horizontalDirection < 0) width = Math.min(width, startLeft + startWidth);
  const fitScale = Math.min(1, cropMaxWidth / width, cropMaxHeight / height);
  width *= fitScale;
  height *= fitScale;
  setCropFrameSize(width, height);

  if (horizontalDirection) {
    const left = horizontalDirection < 0 ? startLeft + startWidth - width : startLeft;
    cropViewport.style.marginLeft = `${Math.max(0, left)}px`;
    cropViewport.style.marginRight = "0";
  }
}

function getCropViewportSize() {
  return { width: cropViewport.clientWidth, height: cropViewport.clientHeight };
}

function updateCropImagePosition() {
  if (!cropImage.naturalWidth || !cropImage.naturalHeight) return;
  const bounds = getCropViewportSize();
  if (!bounds.width || !bounds.height) return;

  const baseScale = Math.max(
    bounds.width / cropImage.naturalWidth,
    bounds.height / cropImage.naturalHeight
  );
  const scale = baseScale * Number(cropZoomInput.value);
  const imageWidth = cropImage.naturalWidth * scale;
  const imageHeight = cropImage.naturalHeight * scale;
  const centeredLeft = (bounds.width - imageWidth) / 2;
  const centeredTop = (bounds.height - imageHeight) / 2;
  const left = Math.min(0, Math.max(bounds.width - imageWidth, centeredLeft + cropOffsetX));
  const top = Math.min(0, Math.max(bounds.height - imageHeight, centeredTop + cropOffsetY));

  cropOffsetX = left - centeredLeft;
  cropOffsetY = top - centeredTop;
  cropImage.style.width = `${imageWidth}px`;
  cropImage.style.height = `${imageHeight}px`;
  cropImage.style.left = `${left}px`;
  cropImage.style.top = `${top}px`;
}

function createCroppedImageData() {
  if (cropperInstance) {
    const canvas = cropperInstance.getCroppedCanvas({
      maxWidth: 1200,
      maxHeight: 1200,
      fillColor: "#ffffff",
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "high"
    });
    if (!canvas) throw new Error("切り抜き画像を作成できませんでした。");
    return canvas.toDataURL("image/jpeg", 0.9);
  }
  const bounds = getCropViewportSize();
  const scale = Number.parseFloat(cropImage.style.width) / cropImage.naturalWidth;
  const left = Number.parseFloat(cropImage.style.left);
  const top = Number.parseFloat(cropImage.style.top);
  if (!Number.isFinite(scale) || scale <= 0 || !Number.isFinite(left) || !Number.isFinite(top)) {
    throw new Error("切り抜き範囲を準備できませんでした。もう一度お試しください。");
  }
  const sourceX = Math.max(0, -left / scale);
  const sourceY = Math.max(0, -top / scale);
  const sourceWidth = Math.min(bounds.width / scale, cropImage.naturalWidth - sourceX);
  const sourceHeight = Math.min(bounds.height / scale, cropImage.naturalHeight - sourceY);
  const output = document.createElement("canvas");
  const aspectRatio = bounds.width / bounds.height;
  output.width = aspectRatio >= 1 ? 1200 : Math.max(1, Math.round(1200 * aspectRatio));
  output.height = aspectRatio >= 1 ? Math.max(1, Math.round(1200 / aspectRatio)) : 1200;
  const context = output.getContext("2d");
  if (!context || sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error("切り抜き画像を作成できませんでした。");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, output.width, output.height);
  context.drawImage(
    cropImage,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    output.width,
    output.height
  );
  return output.toDataURL("image/jpeg", 0.9);
}

function cancelImageCrop() {
  faceImageInput.value = "";
  openCropButton.hidden = true;
  openCropButton.disabled = true;
  if (cropperInstance) {
    cropperInstance.destroy();
    cropperInstance = null;
  }
  if (imageCropDialog.open) imageCropDialog.close();
}

cropZoomInput.addEventListener("input", () => {
  cropZoomValue.value = `${Math.round(Number(cropZoomInput.value) * 100)}%`;
  updateCropImagePosition();
});

cropWidthInput.addEventListener("input", () => resizeCropFrame("width"));
cropHeightInput.addEventListener("input", () => resizeCropFrame("height"));
cropAspectLockInput.addEventListener("change", () => {
  cropRatioStatus.textContent = cropAspectLockInput.checked ? "比率固定" : "自由比率";
});

cropResizeHandles.forEach((handle) => {
  handle.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    handle.setPointerCapture(event.pointerId);
    cropResizeDrag = {
      pointerId: event.pointerId,
      direction: handle.dataset.cropHandle,
      startX: event.clientX,
      startY: event.clientY,
      startWidth: cropFrameWidth,
      startHeight: cropFrameHeight,
      startLeft: cropViewport.offsetLeft
    };
  });

  handle.addEventListener("pointermove", (event) => {
    if (!cropResizeDrag || event.pointerId !== cropResizeDrag.pointerId) return;
    resizeCropFrameFromHandle(
      cropResizeDrag.direction,
      event.clientX - cropResizeDrag.startX,
      event.clientY - cropResizeDrag.startY,
      cropResizeDrag.startWidth,
      cropResizeDrag.startHeight
    );
  });

  const stopResize = (event) => {
    if (cropResizeDrag?.pointerId === event.pointerId) cropResizeDrag = null;
  };
  handle.addEventListener("pointerup", stopResize);
  handle.addEventListener("pointercancel", stopResize);
});

cropViewport.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  event.preventDefault();
  cropViewport.setPointerCapture(event.pointerId);
  cropDrag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    offsetX: cropOffsetX,
    offsetY: cropOffsetY
  };
});

cropViewport.addEventListener("pointermove", (event) => {
  if (!cropDrag || event.pointerId !== cropDrag.pointerId) return;
  cropOffsetX = cropDrag.offsetX + event.clientX - cropDrag.startX;
  cropOffsetY = cropDrag.offsetY + event.clientY - cropDrag.startY;
  updateCropImagePosition();
});

cropViewport.addEventListener("pointerup", (event) => {
  if (cropDrag?.pointerId === event.pointerId) cropDrag = null;
});
cropViewport.addEventListener("pointercancel", () => { cropDrag = null; });
window.addEventListener("resize", () => {
  if (imageCropDialog.open) {
    fitCropViewportToImage();
    updateCropImagePosition();
  }
});

applyImageCropButton.addEventListener("click", () => {
  try {
    setSelectedImage(createCroppedImageData());
    imageCropDialog.close();
  } catch (error) {
    cropError.textContent = error.message;
    cropError.classList.remove("hidden");
  }
});

cancelImageCropButton.addEventListener("click", cancelImageCrop);
imageCropDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  cancelImageCrop();
});
imageCropDialog.addEventListener("close", () => {
  if (cropperInstance) {
    cropperInstance.destroy();
    cropperInstance = null;
  }
  cropImage.removeAttribute("src");
  cropImage.style.removeProperty("width");
  cropImage.style.removeProperty("height");
  cropImage.style.removeProperty("left");
  cropImage.style.removeProperty("top");
  cropViewport.style.removeProperty("width");
  cropViewport.style.removeProperty("height");
  cropFrameWidth = 0;
  cropFrameHeight = 0;
  cropMaxWidth = 0;
  cropMaxHeight = 0;
  cropDrag = null;
  cropResizeDrag = null;
});

const guidedScanSteps = [
  { key: "front", label: "正面を向いてください" },
  { key: "left45", label: "顔を左斜め45度へ向けてください" },
  { key: "left90", label: "顔を左真横へ向けてください" },
  { key: "right45", label: "顔を右斜め45度へ向けてください" },
  { key: "right90", label: "顔を右真横へ向けてください" },
  { key: "up", label: "顔を少し上へ向けてください" },
  { key: "down", label: "顔を少し下へ向けてください" }
];

// The burst is silent because the stream is opened with audio disabled.
// Keeping several landmark samples per pose gives later reconstruction code
// more stable input than relying on one frame captured at a single instant.
const GUIDED_FRONT_FRAME_COUNT = 1;
const GUIDED_DIRECTION_FRAME_COUNT = 15;
const GUIDED_BURST_DURATION_MS = 2000;
const GUIDED_BURST_INTERVAL_MS = 125;
const GUIDED_POSE_SETTLE_MS = 2000;
const GUIDED_DIRECTION_GRACE_MS = 1800;
const GUIDED_YAW_THRESHOLD = 4;
const GUIDED_PITCH_THRESHOLD = 1;
const scanDirectionAudio = {
  intro: new Audio("/assets/scan-audio/start.mp3"),
  front: new Audio("/assets/scan-audio/front.mp3"),
  left45: new Audio("/assets/scan-audio/left45.mp3"),
  left90: new Audio("/assets/scan-audio/left%20(2).mp3"),
  right45: new Audio("/assets/scan-audio/right45.mp3"),
  right90: new Audio("/assets/scan-audio/right%20(2).mp3"),
  up: new Audio("/assets/scan-audio/up%20(2).mp3"),
  down: new Audio("/assets/scan-audio/down.mp3")
};
const scanFeedbackAudio = {
  retry: new Audio("/assets/scan-audio/retry.mp3"),
  closer: new Audio("/assets/scan-audio/move-closer.mp3"),
  away: new Audio("/assets/scan-audio/move-away.mp3"),
  left: new Audio("/assets/scan-audio/adjust-left.mp3"),
  right: new Audio("/assets/scan-audio/adjust-right.mp3"),
  up: new Audio("/assets/scan-audio/adjust-up.mp3"),
  down: new Audio("/assets/scan-audio/adjust-down.mp3")
};
Object.values(scanDirectionAudio).forEach((audio) => {
  audio.preload = "auto";
});
Object.values(scanFeedbackAudio).forEach((audio) => {
  audio.preload = "auto";
});
let scanAudioContext = null;
let lastScanFeedbackKey = "";
let lastScanFeedbackAt = 0;
let scanAudioSequence = 0;
let scanAudioEnabled = false;
let scanAudioUnlockPromise = null;

function showScanAudioEnableButton() {
  scanAudioEnableButton?.classList.remove("hidden");
}

function hideScanAudioEnableButton() {
  scanAudioEnableButton?.classList.add("hidden");
}

async function unlockScanAudio(stepKey = "front") {
  if (scanAudioEnabled) return true;
  if (scanAudioUnlockPromise) return scanAudioUnlockPromise;

  const audio = scanDirectionAudio[stepKey] || scanDirectionAudio.front;
  scanAudioUnlockPromise = (async () => {
    try {
      // Start audible playback directly from the user gesture. A muted
      // play/pause is not sufficient to unlock unmuted audio in every browser.
      Object.values(scanDirectionAudio).forEach((item) => {
        if (item !== audio) {
          item.pause();
          item.currentTime = 0;
        }
      });
      audio.currentTime = 0;
      // Some desktop browsers leave play() pending while the media session is
      // being negotiated. Audio is optional; never block the face scan on it.
      await Promise.race([
        audio.play(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("audio-unlock-timeout")), 1200))
      ]);
      scanAudioEnabled = true;
      hideScanAudioEnableButton();
      return true;
    } catch (error) {
      showScanAudioEnableButton();
      if (error?.name !== "NotAllowedError") console.warn("Scan audio unlock failed", error);
      return false;
    } finally {
      scanAudioUnlockPromise = null;
    }
  })();
  return scanAudioUnlockPromise;
}

function playScanDirectionAudio(stepKey) {
  const audio = scanDirectionAudio[stepKey]
    || scanDirectionAudio[stepKey.startsWith("left") ? "left45" : stepKey.startsWith("right") ? "right45" : stepKey];
  if (!audio) return;
  Object.values(scanDirectionAudio).forEach((item) => {
    if (item !== audio) {
      item.pause();
      item.currentTime = 0;
    }
  });
  audio.currentTime = 0;
  const playPromise = audio.play();
  playPromise?.catch((error) => {
    // Keep scanning usable when the browser blocks autoplay, but expose the
    // reason during development instead of silently hiding every audio error.
    if (error?.name === "NotAllowedError") showScanAudioEnableButton();
    if (error?.name !== "NotAllowedError") console.warn("Scan audio playback failed", error);
  });
}

function playScanFeedbackAudio(feedbackKey, stepKey) {
  const audio = scanFeedbackAudio[feedbackKey];
  if (!audio) return;
  const now = performance.now();
  if (lastScanFeedbackKey === feedbackKey && now - lastScanFeedbackAt < 1800) return;
  lastScanFeedbackKey = feedbackKey;
  lastScanFeedbackAt = now;
  const sequence = ++scanAudioSequence;
  Object.values(scanDirectionAudio).forEach((item) => {
    item.pause();
    item.currentTime = 0;
  });
  Object.values(scanFeedbackAudio).forEach((item) => {
    if (item !== audio) {
      item.pause();
      item.currentTime = 0;
    }
  });
  audio.onended = () => {
    if (sequence !== scanAudioSequence || !guidedScan || guidedScanSteps[guidedScan.index]?.key !== stepKey) return;
    const retryAudio = scanFeedbackAudio.retry;
    retryAudio.onended = () => {
      if (sequence === scanAudioSequence && guidedScan && guidedScanSteps[guidedScan.index]?.key === stepKey) playScanDirectionAudio(stepKey);
    };
    retryAudio.currentTime = 0;
    retryAudio.play().catch(() => playScanDirectionAudio(stepKey));
  };
  audio.currentTime = 0;
  const playPromise = audio.play();
  playPromise?.catch((error) => {
    if (error?.name === "NotAllowedError") showScanAudioEnableButton();
    if (error?.name !== "NotAllowedError") console.warn("Scan feedback audio playback failed", error);
  });
}

function playScanBeep() {
  try {
    scanAudioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    if (scanAudioContext.state === "suspended") scanAudioContext.resume();
    const oscillator = scanAudioContext.createOscillator();
    const gain = scanAudioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, scanAudioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, scanAudioContext.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, scanAudioContext.currentTime + 0.09);
    oscillator.connect(gain).connect(scanAudioContext.destination);
    oscillator.start();
    oscillator.stop(scanAudioContext.currentTime + 0.1);
  } catch (error) {
    // Audio guidance is optional; scanning must continue if the browser blocks it.
  }
}

async function waitForCameraPreview(timeout = 2500) {
  if (!cameraPreview) return false;
  cameraPreview.muted = true;
  cameraPreview.setAttribute("muted", "");
  cameraPreview.playsInline = true;
  try { await cameraPreview.play(); } catch (error) {
    if (error?.name !== "NotAllowedError") console.warn("Camera preview playback failed", error);
  }
  const startedAt = performance.now();
  while (performance.now() - startedAt < timeout) {
    if (cameraPreview.videoWidth > 0 && cameraPreview.videoHeight > 0 && cameraPreview.readyState >= 2) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return cameraPreview.videoWidth > 0 && cameraPreview.videoHeight > 0;
}

startCameraButton.addEventListener("click", async () => {
  const cameraGeneration = privacyGeneration;
  void unlockScanAudio("intro");
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    cameraMessage.textContent = "このブラウザではカメラを使用できません。";
    return;
  }

  try {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 960 },
          height: { ideal: 720 }
        },
        audio: false
      });
    } catch (error) {
      // Safariの一部端末は理想値付き制約を拒否するため、基本制約で再試行する。
      if (!["OverconstrainedError", "ConstraintNotSatisfiedError"].includes(error?.name)) throw error;
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }
    if (cameraGeneration !== privacyGeneration) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    cameraStream = stream;
    cameraPreview.srcObject = cameraStream;
    syncCameraPreviewFlip();
    const previewReady = await waitForCameraPreview();
    cameraScreen.classList.remove("hidden");
    document.body.classList.add("camera-open");
    resetGuidedScan();
    captureButton.disabled = false;
    manualCaptureButton.disabled = true;
    stopCameraButton.disabled = false;
    startCameraButton.disabled = true;
    captureButton.textContent = "顔スキャンを開始";
    cameraMessage.textContent = previewReady
      ? "専用画面で写真を撮影してください。"
      : "カメラ映像を準備中です。表示されるまで少しお待ちください。";
  } catch (error) {
    const cameraErrorMessage = {
      NotAllowedError: "カメラの使用が拒否されています。Safariのサイト設定でカメラを許可してください。",
      NotFoundError: "カメラが見つかりません。カメラを使用中の他アプリを閉じてください。",
      NotReadableError: "カメラを使用できません。別のアプリがカメラを使用していないか確認してください。",
      SecurityError: "安全な接続（HTTPS）で開いてからカメラを許可してください。"
    }[error?.name] || "カメラを起動できませんでした。ブラウザのカメラ許可を確認してください。";
    cameraMessage.textContent = cameraErrorMessage;
  }
});

captureButton.addEventListener("click", async () => {
  if (!cameraStream || captureButton.disabled) return;
  // Re-issue the first instruction directly from the user's click so Chrome's
  // media policy does not prevent the guidance after a permission prompt.
  if (!guidedScan) await unlockScanAudio("front");
  void startGuidedScan();
});

scanAudioEnableButton?.addEventListener("click", async () => {
  const currentStep = guidedScanSteps[guidedScan?.index || 0]?.key || "front";
  const enabled = await unlockScanAudio(currentStep);
  if (!enabled) return;
  cameraScanStatus.textContent = "音声案内を有効にしました。音声に従ってください。";
});

function captureCameraFrame(maxCaptureSize = 720, quality = 0.82) {
  const videoWidth = cameraPreview.videoWidth;
  const videoHeight = cameraPreview.videoHeight;

  if (!videoWidth || !videoHeight) {
    return "";
  }

  const captureScale = Math.min(1, maxCaptureSize / Math.max(videoWidth, videoHeight));
  const captureWidth = Math.max(1, Math.round(videoWidth * captureScale));
  const captureHeight = Math.max(1, Math.round(videoHeight * captureScale));

  captureCanvas.width = captureWidth;
  captureCanvas.height = captureHeight;
  const context = captureCanvas.getContext("2d");
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, captureWidth, captureHeight);

  if (cameraFlipFixInput?.checked) {
    context.translate(captureWidth, 0);
    context.scale(-1, 1);
  }

  context.drawImage(cameraPreview, 0, 0, captureWidth, captureHeight);
  context.setTransform(1, 0, 0, 1, 0, 0);
  return captureCanvas.toDataURL("image/jpeg", quality);
}

function captureWithoutScan() {
  if (!cameraStream) return;
  clearTimeout(guidedScanTimer);
  guidedScanTimer = null;
  guidedScan = null;
  const imageData = captureCameraFrame();
  if (!imageData) {
    cameraScanStatus.textContent = "カメラ映像の準備中です。少し待ってください。";
    return;
  }

  setSelectedImage(imageData);
  const capturedMessage = cameraFlipFixInput?.checked
    ? "左右反転を補正して、撮影した写真を顔画像として登録しました。"
    : "撮影した写真を顔画像として登録しました。";
  stopCamera(capturedMessage);
}

function resetGuidedScan() {
  clearTimeout(guidedScanTimer);
  guidedScanTimer = null;
  guidedScanBusy = false;
  guidedScan = null;
  cameraDirection.textContent = "正面";
  cameraDirection.classList.remove("is-detected");
  cameraScanStatus.textContent = "顔をガイドの中央に合わせてください。";
  cameraScanProgressBar.style.width = "0%";
  cameraScanSteps.querySelectorAll("span").forEach((item) => {
    item.classList.remove("active", "done");
    item.hidden = !isPaidPlan() && item.dataset.scanStep !== "front";
  });
}

async function startGuidedScan() {
  if (!cameraStream || guidedScan) return;
  if (!cameraPreview.videoWidth || !cameraPreview.videoHeight) {
    cameraScanStatus.textContent = "カメラ映像を準備中です。少しお待ちください。";
    await waitForCameraPreview();
    if (!cameraStream || !cameraPreview.videoWidth || !cameraPreview.videoHeight) {
      captureButton.disabled = false;
      captureButton.textContent = "顔スキャンを再試行";
      cameraScanStatus.textContent = "カメラ映像を取得できませんでした。カメラの許可を確認して再試行してください。";
      return;
    }
  }
  if (!window.FaceBalanceAnalyzer) {
    cameraScanStatus.textContent = "顔解析を読み込めません。通常撮影を使用してください。";
    captureButton.disabled = false;
    captureButton.textContent = "顔スキャンを再試行";
    return;
  }

  guidedScan = {
    index: 0,
    stableFrames: 0,
    views: {},
    retryAttemptsByStep: {},
    horizontalSign: 0,
    verticalSign: 0,
    failures: 0,
    stepStartedAt: 0,
    frontOnly: !isPaidPlan()
  };
  cameraScanSteps.querySelectorAll("span").forEach((item) => { item.hidden = guidedScan.frontOnly && item.dataset.scanStep !== "front"; });
  captureButton.disabled = true;
  captureButton.textContent = "スキャン中…";
  cameraScanStatus.textContent = "これから音声案内が流れます。音声に従って顔を動かしてください。";
  updateGuidedScanUi();
  scheduleGuidedScan(100);
}

function scheduleGuidedScan(delay = 320) {
  clearTimeout(guidedScanTimer);
  guidedScanTimer = setTimeout(processGuidedScanFrame, delay);
}

async function processGuidedScanFrame() {
  if (!cameraStream || !guidedScan || guidedScanBusy) return;
  const scanGeneration = privacyGeneration;
  guidedScanBusy = true;

  try {
    const imageData = captureCameraFrame(480, 0.72);
    if (!imageData) {
      cameraScanStatus.textContent = "カメラ映像の準備中です。";
      return;
    }

    const analysis = await window.FaceBalanceAnalyzer.analyze(imageData);
    if (scanGeneration !== privacyGeneration || !guidedScan) return;
    const step = guidedScanSteps[guidedScan.index];
    const accepted = isGuidedScanPoseAccepted(step.key, analysis.metrics);
    const distanceIssue = getGuidedDistanceIssue(step.key, analysis.metrics);
    guidedScan.failures = 0;

    if (distanceIssue) {
      guidedScan.stableFrames = 0;
      guidedScan.invalidPoseSince = null;
      cameraDirection.classList.remove("is-detected");
      cameraScanStatus.textContent = createGuidedScanHint(step.key, analysis.metrics, false);
    } else if (accepted) {
      guidedScan.stableFrames += 1;
      guidedScan.invalidPoseSince = null;
      cameraDirection.classList.add("is-detected");
      cameraScanStatus.textContent = `${step.label} そのまま少し止まってください。`;
      if (guidedScan.stableFrames >= 2 && performance.now() - guidedScan.stepStartedAt >= GUIDED_POSE_SETTLE_MS) {
        await acceptGuidedScanView(step.key, imageData, analysis);
      }
    } else if (performance.now() - guidedScan.stepStartedAt < GUIDED_DIRECTION_GRACE_MS) {
      guidedScan.stableFrames = 0;
      cameraDirection.classList.remove("is-detected");
      cameraScanStatus.textContent = `${step.label}に合わせています…`;
    } else {
      guidedScan.stableFrames = 0;
      guidedScan.invalidPoseSince ||= performance.now();
      cameraDirection.classList.remove("is-detected");
      const feedbackStartedAt = lastScanFeedbackAt;
      const wrongPoseSustained = performance.now() - guidedScan.invalidPoseSince >= GUIDED_POSE_SETTLE_MS;
      cameraScanStatus.textContent = createGuidedScanHint(step.key, analysis.metrics, wrongPoseSustained);
      if (lastScanFeedbackAt !== feedbackStartedAt) {
        const stepRetryCount = (guidedScan.retryAttemptsByStep[step.key] || 0) + 1;
        guidedScan.retryAttemptsByStep[step.key] = stepRetryCount;
        if (stepRetryCount > 3) {
          clearTimeout(guidedScanTimer);
          guidedScanTimer = null;
          guidedScan = null;
          captureButton.disabled = false;
          captureButton.textContent = "顔スキャンを再試行";
          cameraScanStatus.textContent = "スキャンに何度も失敗しました。再試行ボタンを押してください。";
        }
      }
    }
  } catch (error) {
    if (scanGeneration !== privacyGeneration || !guidedScan) return;
    guidedScan.failures += 1;
    guidedScan.stableFrames = 0;
    cameraDirection.classList.remove("is-detected");
    cameraScanStatus.textContent = guidedScan.failures > 5
      ? "顔を検出できません。明るい場所でガイド中央に合わせるか、通常撮影を使用してください。"
      : "顔を探しています。ガイドの中央に合わせてください。";
    if (guidedScan.failures > 5) {
      clearTimeout(guidedScanTimer);
      guidedScanTimer = null;
      guidedScan = null;
      captureButton.disabled = false;
      captureButton.textContent = "顔スキャンを再試行";
    }
  } finally {
    guidedScanBusy = false;
    if (guidedScan) scheduleGuidedScan();
  }
}

function isGuidedScanPoseAccepted(stepKey, metrics) {
  const isSidePose = stepKey.startsWith("left") || stepKey.startsWith("right");
  // A profile face is naturally narrower in the landmark box, so use a more
  // forgiving framing range for the four horizontal poses.
  const centered = metrics.frameCenterOffsetX <= (isSidePose ? 30 : 22)
    && metrics.frameCenterOffsetY <= (isSidePose ? 32 : 28);
  const suitableSize = metrics.faceWidthInFrame >= (isSidePose ? 10 : 18)
    && metrics.faceWidthInFrame <= 82;
  if (!centered || !suitableSize) return false;

  if (stepKey === "front") {
    return Math.abs(metrics.yawRatio) <= 10 && Math.abs(metrics.eyeTiltDegrees) <= 8;
  }

  const front = guidedScan.views.front.analysis.metrics;
  const yawDifference = metrics.yawRatio - front.yawRatio;
  // The camera preview/capture can report the yaw sign differently depending
  // on mirroring and browser implementation. For scanning, prioritize a
  // sufficient turn from the front over the sign so a valid left/right pose
  // is not rejected solely because of that implementation detail.
  const yawThreshold = stepKey.endsWith("90") ? 10 : GUIDED_YAW_THRESHOLD;
  if (stepKey.startsWith("left")) {
    return Math.abs(yawDifference) >= yawThreshold;
  }
  if (stepKey.startsWith("right")) {
    return Math.abs(yawDifference) >= yawThreshold;
  }
  const pitchDifference = metrics.pitchRatio - front.pitchRatio;
  if (stepKey === "up") return pitchDifference <= -GUIDED_PITCH_THRESHOLD;
  if (stepKey === "down") {
    return pitchDifference >= GUIDED_PITCH_THRESHOLD;
  }
  return false;
}

function getGuidedDistanceIssue(stepKey, metrics) {
  const isSidePose = stepKey.startsWith("left") || stepKey.startsWith("right");
  const minimum = isSidePose ? 10 : 18;
  if (metrics.faceWidthInFrame < minimum) return "closer";
  if (metrics.faceWidthInFrame > 82) return "away";
  return "";
}

async function captureGuidedBurst(stepKey, firstImageData, firstAnalysis) {
  const frames = [{
    imageData: firstImageData,
    landmarks: firstAnalysis.landmarks,
    meshConnections: firstAnalysis.meshConnections,
    metrics: firstAnalysis.metrics,
    capturedAt: new Date().toISOString()
  }];
  const startedAt = performance.now();
  const targetFrameCount = stepKey === "front" ? GUIDED_FRONT_FRAME_COUNT : GUIDED_DIRECTION_FRAME_COUNT;
  if (targetFrameCount === 1) return { imageData: firstImageData, analysis: firstAnalysis, frames };
  cameraScanStatus.textContent = `${guidedScanSteps.find((step) => step.key === stepKey)?.label || "この方向"}を連写中…`;
  playScanBeep();
  const beepTimer = setInterval(playScanBeep, 500);

  try {
    while (performance.now() - startedAt < GUIDED_BURST_DURATION_MS && frames.length < targetFrameCount && cameraStream && guidedScan) {
      await new Promise((resolve) => setTimeout(resolve, GUIDED_BURST_INTERVAL_MS));
      const imageData = captureCameraFrame(480, 0.72);
      if (!imageData) continue;
      try {
        const analysis = await window.FaceBalanceAnalyzer.analyze(imageData);
        frames.push({
          imageData,
          landmarks: analysis.landmarks,
          meshConnections: analysis.meshConnections,
          metrics: analysis.metrics,
          capturedAt: new Date().toISOString()
        });
      } catch (error) {
        // A single missed frame should not cancel the burst.
      }
    }
  } finally {
    clearInterval(beepTimer);
  }

  const representative = frames[Math.floor(frames.length / 2)] || frames[0];
  return { imageData: representative.imageData, analysis: {
    ok: true,
    landmarks: representative.landmarks,
    meshConnections: representative.meshConnections,
    metrics: representative.metrics
  }, frames };
}

async function acceptGuidedScanView(stepKey, imageData, analysis) {
  const burst = await captureGuidedBurst(stepKey, imageData, analysis);
  const front = guidedScan.views.front?.analysis.metrics;
  guidedScan.views[stepKey] = {
    imageData: burst.imageData,
    analysis: burst.analysis,
    burstFrames: burst.frames,
    capture: {
      capturedAt: new Date().toISOString(),
      sourceWidth: cameraPreview.videoWidth,
      sourceHeight: cameraPreview.videoHeight,
      imageWidth: captureCanvas.width,
      imageHeight: captureCanvas.height,
      faceWidthInFrame: burst.analysis.metrics.faceWidthInFrame,
      faceHeightInFrame: burst.analysis.metrics.faceHeightInFrame,
      frameCenterOffsetX: burst.analysis.metrics.frameCenterOffsetX,
      frameCenterOffsetY: burst.analysis.metrics.frameCenterOffsetY,
      yawRatio: burst.analysis.metrics.yawRatio,
      pitchRatio: burst.analysis.metrics.pitchRatio,
      burstFrameCount: burst.frames.length,
      burstDurationMs: GUIDED_BURST_DURATION_MS
    }
  };
  if (stepKey === "left") {
    guidedScan.horizontalSign = Math.sign(burst.analysis.metrics.yawRatio - front.yawRatio) || 1;
  }
  if (stepKey === "up") {
    guidedScan.verticalSign = Math.sign(burst.analysis.metrics.pitchRatio - front.pitchRatio) || 1;
  }

  const completedItem = cameraScanSteps.querySelector(`[data-scan-step="${stepKey}"]`);
  completedItem?.classList.remove("active");
  completedItem?.classList.add("done");
  if (guidedScan.frontOnly && stepKey === "front") {
    completeGuidedScan();
    return;
  }
  guidedScan.index += 1;
  guidedScan.stableFrames = 0;

  if (guidedScan.index >= guidedScanSteps.length) {
    completeGuidedScan();
    return;
  }
  updateGuidedScanUi();
}

function updateGuidedScanUi() {
  if (!guidedScan) return;
  const step = guidedScanSteps[guidedScan.index];
  guidedScan.stepStartedAt = performance.now();
  playScanDirectionAudio(step.key);
  cameraDirection.textContent = step.key === "front" ? "正面" : step.label.replace("顔を", "").replace("ください", "");
  cameraScanStatus.textContent = guidedScan.index === 0
    ? `これから音声案内が流れます。音声に従ってください。${step.label}`
    : `音声案内に従ってください。${step.label}`;
  cameraScanSteps.querySelectorAll("span").forEach((item) => item.classList.remove("active"));
  cameraScanSteps.querySelector(`[data-scan-step="${step.key}"]`)?.classList.add("active");
  cameraScanProgressBar.style.width = `${guidedScan.index / guidedScanSteps.length * 100}%`;
}

function createGuidedScanHint(stepKey, metrics, allowDirectionFeedback = true) {
  const distanceIssue = getGuidedDistanceIssue(stepKey, metrics);
  if (distanceIssue === "closer") {
    playScanFeedbackAudio("closer", stepKey);
    return "カメラへ少し近づいてください。";
  }
  if (distanceIssue === "away") {
    playScanFeedbackAudio("away", stepKey);
    return "カメラから少し離れてください。";
  }
  if (metrics.frameCenterOffsetX > 18) {
    playScanFeedbackAudio(metrics.frameCenterOffsetX > 0 ? "right" : "left", stepKey);
    return "顔をガイドの中央へ移動してください。";
  }
  if (metrics.frameCenterOffsetY > 24) {
    playScanFeedbackAudio(metrics.frameCenterOffsetY > 0 ? "down" : "up", stepKey);
    return "顔をガイドの中央へ移動してください。";
  }
  if (allowDirectionFeedback && stepKey.startsWith("left")) playScanFeedbackAudio("left", stepKey);
  if (allowDirectionFeedback && stepKey.startsWith("right")) playScanFeedbackAudio("right", stepKey);
  if (allowDirectionFeedback && stepKey === "up") playScanFeedbackAudio("up", stepKey);
  if (allowDirectionFeedback && stepKey === "down") playScanFeedbackAudio("down", stepKey);
  return guidedScanSteps.find((step) => step.key === stepKey)?.label || "顔をゆっくり動かしてください。";
}

function completeGuidedScan() {
  const frontView = guidedScan.views.front;
  const scanSummary = {
    completed: true,
    viewCount: Object.keys(guidedScan.views).length,
    // Keep landmark data from every accepted direction for 3D reconstruction.
    // Camera images remain in memory for the current simulation. Landmark
    // samples from each silent burst are retained for reconstruction.
    views: Object.fromEntries(Object.entries(guidedScan.views).map(([key, view]) => [key, {
      imageData: view.imageData,
      landmarks: view.analysis.landmarks,
      meshConnections: view.analysis.meshConnections,
      metrics: view.analysis.metrics,
      burstFrames: view.burstFrames,
      capture: view.capture
    }]))
  };
  cameraScanProgressBar.style.width = "100%";
  cameraDirection.textContent = "完了";
  cameraDirection.classList.add("is-detected");
  cameraScanStatus.textContent = `${scanSummary.viewCount}方向の確認が完了しました。正面写真を登録します。`;
  setSelectedImage(frontView.imageData);
  latestFaceAnalysis = { ...frontView.analysis, scan: scanSummary };
  analyzedImageData = selectedImageData;
  guidedScan = null;
  clearTimeout(guidedScanTimer);
  guidedScanTimer = null;
  setTimeout(() => stopCamera(`${scanSummary.viewCount}方向の顔スキャンと無音撮影が完了し、正面写真を登録しました。`), 700);
}

stopCameraButton.addEventListener("click", () => stopCamera());

simulateButton.addEventListener("click", async () => {
  if (simulateButton.disabled) return;
  try { await window.PlanPolicy?.initialize?.(); }
  catch (error) { showSimulationError(error.message || "プランを確認できませんでした。"); return; }
  const planType = window.PlanPolicy?.getPlanContext?.()?.entitlementPlanType || "free";
  simulateButton.disabled = true;
  const originalLabel = simulateButton.textContent;
  simulateButton.textContent = "シミュレーション準備中…";
  setSimulationStatus("入力内容を確認しています…");
  let operationId = null;
  try {
    const requestValidation = window.InputGuard?.validateAestheticRequest(requestTextInput.value)
      || { ok: true, sanitized: requestTextInput.value.trim() };
    if (!requestValidation.ok) {
      throw new Error(requestValidation.message);
    }
    // Keep the original text for the user's ideal-image wording. The sanitized
    // keyword list is only used for matching local recommendations.
    const requestText = String(requestTextInput.value || "").replace(/[\u0000-\u001f<>]/g, " ").trim();
    const requestKeywords = requestValidation.sanitized;

    if (!selectedImageData) {
      showSimulationError("顔画像を選択するか、カメラで撮影してください。");
      return;
    }

    if (!genderSelect.value) {
      showSimulationError("性別を選択してください。");
      genderSelect.focus();
      return;
    }

    operationId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 18)}`;
    latestResult = createSimulationResult(requestText, planType, requestKeywords);
    latestResult.operationId = operationId;
    setSimulationStep("result");
    setSimulationStatus("顔画像を解析しています…");
    // Move to the result area immediately so progress is visible whether the
    // user started from above or below it.
    scrollToSimulationResult(resultPanel);
    await renderResult(latestResult);
  } catch (error) {
    console.error("Simulation failed", error, {
      name: error?.name,
      message: error?.message,
      stack: error?.stack
    });
    if (Number(error?.status) === 429) {
      setSimulationStatus("シミュレーション残り回数が0回です。追加回数を選択してください。");
      showSimulationTopupDialog();
    } else {
      const detail = error?.message || "入力内容または通信状態を確認してください。";
      showSimulationError(`シミュレーションを開始できませんでした。${detail}`);
    }
  } finally {
    await refreshSimulationUsage();
    simulateButton.disabled = false;
    simulateButton.textContent = originalLabel;
  }
});

simulationTopupCloseButton?.addEventListener("click", closeSimulationTopupDialog);
simulationTopupLaterButton?.addEventListener("click", closeSimulationTopupDialog);
simulationTopupDialog?.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeSimulationTopupDialog();
});
simulationTopupAddButton?.addEventListener("click", async () => {
  if (simulationTopupAddButton.disabled) return;
  simulationTopupAddButton.disabled = true;
  if (simulationTopupStatus) simulationTopupStatus.textContent = "追加回数を反映しています…";
  try {
    const result = await window.PlanPolicy.addServerBonusSimulations();
    await refreshSimulationUsage();
    setSimulationStatus(`15回追加しました。追加残数：${result.bonusSimulations}回。もう一度シミュレーションを実行できます。`);
    closeSimulationTopupDialog();
  } catch (error) {
    if (simulationTopupStatus) simulationTopupStatus.textContent = error.message || "追加回数を反映できませんでした。";
    simulationTopupAddButton.disabled = false;
  }
});

saveButton.addEventListener("click", async () => {
  if (latestResult) await window.AccountData.saveHistory(latestResult);
});

clearHistoryButton?.addEventListener("click", () => {
  window.AccountData?.clearHistory?.();
});

window.addEventListener("beforeunload", () => stopCamera());
window.addEventListener("app-authorized", () => { void refreshSimulationUsage(); });
window.addEventListener("plan-state-changed", () => { void refreshSimulationUsage(); });
void refreshSimulationUsage();

function setSelectedImage(imageData) {
  selectedImageData = imageData;
  analyzedImageData = "";
  latestFaceAnalysis = null;
  simulateButton.disabled = false;
  imagePreview.innerHTML = `<img src="${selectedImageData}" alt="選択した顔画像">`;
  updateComparisonAspectRatio(selectedImageData);
}

function updateComparisonAspectRatio(imageData) {
  if (!imageData) return;
  const image = new Image();
  image.onload = () => {
    if (!image.naturalWidth || !image.naturalHeight) return;
    const ratio = `${image.naturalWidth} / ${image.naturalHeight}`;
    // Set the ratio on each media frame directly so later layout rules cannot
    // fall back to the comparison panel's default ratio.
    beforeImage?.style.setProperty("aspect-ratio", ratio);
    afterImage?.style.setProperty("aspect-ratio", ratio);
    comparisonPanel?.style.setProperty("--comparison-aspect-ratio", ratio);
  };
  image.src = imageData;
}

openCropButton.addEventListener("click", () => {
  if (!selectedImageData) return;
  openImageCrop(selectedImageData, privacyGeneration);
  return;
  const image = new Image();
  image.onload = () => {
    const max = 620;
    const scale = Math.min(1, max / image.naturalWidth);
    cropCanvas.width = Math.round(image.naturalWidth * scale);
    cropCanvas.height = Math.round(image.naturalHeight * scale);
    cropCanvas.getContext("2d").drawImage(image, 0, 0, cropCanvas.width, cropCanvas.height);
    cropState = { image, left: 0, top: 0, right: cropCanvas.width, bottom: cropCanvas.height };
    cropModal.hidden = false;
    renderCropHandles();
  };
  image.src = selectedImageData;
});
cancelCropButton.addEventListener("click", () => { cropModal.hidden = true; });
applyCropButton.addEventListener("click", () => {
  if (!cropState) return;
  const { image, left, top, right, bottom } = cropState;
  const scale = image.naturalWidth / cropCanvas.width;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((right - left) * scale));
  canvas.height = Math.max(1, Math.round((bottom - top) * scale));
  canvas.getContext("2d").drawImage(image, left * scale, top * scale, (right - left) * scale, (bottom - top) * scale, 0, 0, canvas.width, canvas.height);
  setSelectedImage(canvas.toDataURL("image/jpeg", 0.92));
  cropModal.hidden = true;
});
function renderCropHandles() {
  cropHandles.replaceChildren();
  const { left, top, right, bottom } = cropState;
  const handles = { nw:[left,top], n:[(left+right)/2,top], ne:[right,top], e:[right,(top+bottom)/2], se:[right,bottom], s:[(left+right)/2,bottom], sw:[left,bottom], w:[left,(top+bottom)/2] };
  for (const [name, [x, y]] of Object.entries(handles)) {
    const el = document.createElement("span"); el.className = `crop-handle ${name}`; el.dataset.handle = name; el.style.left = `${x / cropCanvas.width * 100}%`; el.style.top = `${y / cropCanvas.height * 100}%`; cropHandles.append(el);
    el.addEventListener("pointerdown", startCropDrag);
  }
}
function startCropDrag(event) {
  event.preventDefault();
  const name = event.currentTarget.dataset.handle; const start = { ...cropState, x:event.clientX, y:event.clientY };
  const move = (e) => {
    const dx = e.clientX - start.x, dy = e.clientY - start.y, min = 24;
    let { left, top, right, bottom } = start;
    if (name.includes("w")) left = clamp(start.left + dx, 0, start.right - min);
    if (name.includes("e")) right = clamp(start.right + dx, start.left + min, cropCanvas.width);
    if (name.includes("n")) top = clamp(start.top + dy, 0, start.bottom - min);
    if (name.includes("s")) bottom = clamp(start.bottom + dy, start.top + min, cropCanvas.height);
    if (name.length === 2) { const ratio = (start.right-start.left)/(start.bottom-start.top); if (Math.abs(dx) >= Math.abs(dy)) bottom = clamp(top + (right-left)/ratio, start.top+min, cropCanvas.height); else right = clamp(left + (bottom-top)*ratio, start.left+min, cropCanvas.width); }
    cropState = { ...cropState, left, top, right, bottom }; renderCropHandles();
  };
  const end = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); };
  window.addEventListener("pointermove", move); window.addEventListener("pointerup", end);
}

function stopCamera(message = "カメラを停止しました。") {
  if (!cameraStream) {
    cameraScreen?.classList.add("hidden");
    document.body.classList.remove("camera-open");
    return;
  }

  cameraStream.getTracks().forEach((track) => track.stop());
  cameraStream = null;
  cameraPreview.srcObject = null;
  clearTimeout(guidedScanTimer);
  guidedScanTimer = null;
  guidedScan = null;
  cameraScreen?.classList.add("hidden");
  document.body.classList.remove("camera-open");
  captureButton.disabled = true;
  manualCaptureButton.disabled = true;
  stopCameraButton.disabled = true;
  startCameraButton.disabled = false;
  cameraMessage.textContent = message;
}

const fineDetailLabels = {
  "shorten-face": "面長を短く見せる", "slim-cheeks": "頬をすっきり見せる", "soften-jaw": "エラの張りを目立ちにくくする", "shorten-chin": "顎先を短く見せる", "sharpen-jawline": "フェイスラインをシャープにする",
  "open-eyes": "目をぱっちり大きく見せる", "raise-eye-corners": "目尻を少し上げて見せる", "soften-eye-corners": "目尻をやわらかく見せる", "balance-eyes": "目の左右差を目立ちにくくする", "emphasize-under-eye": "涙袋を自然に強調する",
  "straighten-nose": "鼻筋をまっすぐ見せる", "slim-nose-wings": "小鼻をすっきり見せる", "refine-nose-tip": "鼻先を小さくすっきり見せる", "lift-mouth-corners": "口角が上がった印象にする", "fuller-lips": "唇に自然な立体感を出す", "soften-mouth": "口元を控えめに見せる", "round-forehead": "おでこに丸みを出す", "smooth-forehead": "おでこの凹凸を目立ちにくくする",
  "balance-face-length": "顔の縦横比を自然に整える", "center-face": "顔の中心のずれを目立ちにくくする", "balance-cheekbones": "頬骨の張りを目立ちにくくする", "soften-face-outline": "輪郭の角をやわらかく見せる", "balance-brows": "眉の左右差を整えて見せる", "lower-brow-distance": "眉と目の距離を近く見せる", "brighten-eyes": "目元を明るく見せる", "reduce-eye-fatigue": "目元の疲れた印象をやわらげる", "smooth-skin": "肌の質感をなめらかに見せる", "natural-skin-texture": "肌の質感を残して自然に見せる", "reduce-shine": "テカリを控えめに見せる", "soften-shadows": "顔の影をやわらかく見せる", "hair-removal-after": "脱毛後のように肌をなめらかに見せる", "reduce-facial-hair-shadow": "産毛やひげの影を目立ちにくくする", "even-skin-tone": "肌の色むらを均一に見せる", "reduce-redness": "赤みを控えめに見せる", "bright-clear-skin": "明るく清潔感のある肌に見せる"
};

function readProfile() {
  return {
    gender: genderSelect.value,
    style: styleSelect.value,
    eye: eyeSelect.value,
    nose: noseSelect.value,
    face: faceSelect.value,
    mouth: mouthSelect.value,
    forehead: foreheadSelect.value,
    detailFreeText: document.getElementById("detail-free-text")?.value.trim() || "",
    details: [...document.querySelectorAll('input[name="detail-option"]:checked')].map((input) => input.value).filter((value) => Object.hasOwn(fineDetailLabels, value)),
    custom: {
      style: styleCustomInput.value.trim(),
      eye: eyeCustomInput.value.trim(),
      nose: noseCustomInput.value.trim(),
      face: faceCustomInput.value.trim(),
      mouth: mouthCustomInput.value.trim(),
      forehead: foreheadCustomInput.value.trim()
    },
    strength: Number(changeStrengthInput.value),
    imageEngine: imageEngineInput.value,
    region: regionInput.value.trim(),
    budget: budgetInput.value,
    downtime: downtimeInput.value,
    clinicPriority: clinicPriorityInput.value,
    priority: priorityInput.value
  };
}

function createSimulationResult(requestText, _planType, keywordText = requestText) {
  const profile = readProfile();
  const designLabels = createDesignLabels(profile);
  const keywords = buildKeywords(keywordText, profile, designLabels);
  const analysis = createAnalysisText(requestText, profile, designLabels);
  const regionalHospitals = filterHospitalsByRegion(hospitals, profile.region);
  const matchedHospitals = regionalHospitals
    .map((hospital) => ({
      ...hospital,
      score: getHospitalScore(hospital, keywords, profile),
      matchReasons: getHospitalMatchReasons(hospital, keywords, profile),
      tags: [...hospital.tags, "公式情報"]
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  return {
    requestText,
    profile,
    designLabels,
    category: designLabels.style,
    analysis,
    hospitals: matchedHospitals
  };
}

function createDesignLabels(profile) {
  return {
    style: getDesignLabel(profile, "style"),
    eye: getDesignLabel(profile, "eye"),
    nose: getDesignLabel(profile, "nose"),
    face: getDesignLabel(profile, "face"),
    mouth: getDesignLabel(profile, "mouth"),
    forehead: getDesignLabel(profile, "forehead")
  };
}

function getDesignLabel(profile, key) {
  return profile.custom?.[key] || optionLabels[key]?.[profile[key]] || "変更しない";
}

function filterHospitalsByRegion(items, region) {
  const normalizedRegion = normalizeText(region);
  if (!normalizedRegion) return items;

  return items.filter((hospital) => hospital.regions.some((item) => {
    const normalizedItem = normalizeText(item);
    return normalizedItem.includes(normalizedRegion) || normalizedRegion.includes(normalizedItem);
  }));
}

function matchesRequestedKeyword(label, keywords) {
  const normalizedLabel = normalizeText(label);
  const normalizedKeywords = normalizeText(keywords);
  if (normalizedKeywords.includes(normalizedLabel) || normalizedLabel.includes(normalizedKeywords)) return true;

  const featureWords = ["二重", "目元", "クマ", "鼻", "口", "唇", "輪郭", "小顔", "若返り", "脂肪吸引", "豊胸", "ハイフ", "リフト"];
  return featureWords.some((word) => normalizedLabel.includes(word) && normalizedKeywords.includes(word));
}
function getHospitalScore(hospital, keywords, profile) {
  const normalizedKeywords = normalizeText(keywords);
  const normalizedClinicText = normalizeText([
    ...(hospital.strengths || []),
    ...(hospital.tags || []),
    ...(hospital.doctor?.specialties || []),
    ...(hospital.doctor?.qualifications || []),
    hospital.description
  ].join(" "));
  const clinicPriorityKeywords = {
    cost: ["料金", "費用"],
    downtime: ["ダウンタイム", "短期"]
  };
  let score = 0;

  score += hospital.strengths.filter((strength) => matchesRequestedKeyword(strength, keywords)).length * 3;
  score += (hospital.doctor?.specialties || [])
    .filter((specialty) => matchesRequestedKeyword(specialty, keywords))
    .length * 4;
  const clinicKeywords = clinicPriorityKeywords[profile.clinicPriority] || [];
  score += clinicKeywords.filter((keyword) => normalizedClinicText.includes(normalizeText(keyword))).length * 2;
  if (hospital.priceUrl && profile.clinicPriority === "cost") score += 2;
  return score;
}
function getHospitalMatchReasons(hospital, keywords, profile) {
  const normalizedKeywords = normalizeText(keywords);
  const matchedStrengths = [...new Set((hospital.strengths || []).filter((strength) =>
    matchesRequestedKeyword(strength, keywords)
  ))].slice(0, 3);
  const reasons = [];
  const matchedDoctorSpecialties = (hospital.doctor?.specialties || []).filter((specialty) =>
    matchesRequestedKeyword(specialty, keywords)
  );

  if (matchedStrengths.length) reasons.push(`希望部位：${matchedStrengths.join("・")}`);
  if (matchedDoctorSpecialties.length) {
    reasons.push(`担当医の得意分野：${matchedDoctorSpecialties.slice(0, 2).join("・")}`);
  }
  reasons.push(`地域：${hospital.area}`);
  if (profile.clinicPriority === "cost") reasons.push("公式料金表を確認可能");
  if (profile.clinicPriority === "downtime") reasons.push("ダウンタイムは施術ごとに公式ページで要確認");
  if (!matchedStrengths.length) reasons.push("公式掲載メニューから候補化");
  return reasons;
}
function createClinicSummary(profile) {
  const budgetLabels = { any: "予算指定なし", under20: "予算：20万円未満", "20to40": "予算：20〜40万円", over40: "予算：40万円以上" };
  const downtimeLabels = { any: "ダウンタイム指定なし", short: "ダウンタイム：短め", standard: "ダウンタイム：標準", flexible: "ダウンタイム：期間は問わない" };
  const area = profile.region ? "地域：" + profile.region : "地域：全国から相性を優先";
  return area + " / " + budgetLabels[profile.budget] + " / " + downtimeLabels[profile.downtime];
}
function normalizeText(value) {
  return String(value || "").replace(/\s+/g, "").toLowerCase();
}
function buildKeywords(requestText, profile, designLabels = createDesignLabels(profile)) {
  return [
    requestText,
    profile.detailFreeText,
    designLabels.style,
    designLabels.eye,
    designLabels.nose,
    designLabels.face,
    designLabels.mouth,
    designLabels.forehead,
    ...(profile.details || []).map((key) => fineDetailLabels[key]).filter(Boolean)
  ].join(" ");
}

function createAnalysisText(requestText, profile, designLabels = createDesignLabels(profile)) {
  requestText = [requestText, profile.detailFreeText].filter(Boolean).join(" ");
  const priorityText = {
    natural: "自然さを少し残しながら、指定されたパーツの変化が分かるように調整しています。",
    balance: "顔全体のバランスを見ながら、パーツ単体ではなく全体の印象が整うようにしています。",
    visible: "Beforeとの差が分かりやすいように、変化量をやや強めに反映しています。",
    parts: "指定されたパーツの希望を優先して、目・鼻・輪郭・口・おでこの変化が伝わるようにしています。"
  };
  const clinicPriorityText = {
    match: "希望内容との相性",
    cost: "費用を抑えやすい相談",
    downtime: "ダウンタイムを短くしやすい相談"
  };
  const requestPart = requestText ? `入力内容「${requestText}」も全体コメントとして反映しました。` : "選択した理想イメージを中心に作成しました。";
  const clinicFocus = clinicPriorityText[profile.clinicPriority] || clinicPriorityText.match;
  const regionPart = profile.region ? `おすすめクリニックは「${profile.region}」周辺と「${clinicFocus}」を優先して選んでいます。` : `おすすめクリニックは「${clinicFocus}」を優先して選んでいます。`;
  const parts = [
    `性別：${genderLabels[profile.gender] || "未指定"}`,
    `雰囲気：${designLabels.style}`,
    `目元：${designLabels.eye}`,
    `鼻：${designLabels.nose}`,
    `輪郭：${designLabels.face}`,
    `口：${designLabels.mouth}`,
    `おでこ：${designLabels.forehead}`
  ].join("、");

  return `${requestPart} ${parts}をもとにしたAfter予測です。${regionPart}${priorityText[profile.priority]} ※この結果は学習用の参考表示であり、医療診断ではありません。`;
}

function renderAfterImageViewer(container, imageData) {
  if (!container || !imageData) return;
  const image = document.createElement('img');
  image.src = imageData;
  image.alt = 'シミュレーション後の予測イメージ';
  image.className = 'after-simulation-image';
  container.replaceChildren(image);
}

async function renderResult(result) {
  const ownerUid = window.AppAuth?.uid;
  const stillCurrent = () => latestResult === result && (!ownerUid || window.AppAuth?.uid === ownerUid);
  emptyResult.classList.add("hidden");
  resultContent.classList.remove("hidden");
  setSimulationStep("result");
  setSimulationStatus("顔の特徴を解析しています…");
  setSimulationProgress(0);
  saveButton.disabled = true;

  result.beforeImage = selectedImageData;
  beforeImage.innerHTML = `<img src="${selectedImageData}" alt="シミュレーション前の画像">`;
  afterImage.innerHTML = '<div class="loading-state">After画像を生成しています...<span class="after-generation-progress" role="status" aria-live="polite"></span></div>';
  result.faceAnalysis = await analyzeSelectedFace();
  const hasGuidedScan = result.faceAnalysis?.scan?.completed === true;
  const inputValidation = window.InputGuard?.validateFaceInput(result.faceAnalysis);
  if (inputValidation && !inputValidation.ok) throw new Error(inputValidation.message);
  if (!stillCurrent()) return;
  // A file-selected or ordinary camera photo has no scan metadata, so it is a
  // front-only simulation. Only a completed guided scan may request the
  // additional directional images.
  setSimulationProgress(0, hasGuidedScan ? getSimulationDirections().length : 1);
  analysisText.textContent = appendFaceAnalysis(result.analysis, result.faceAnalysis);
  renderFaceScoreComparison(result.faceAnalysis, null);
  await runScanAnimation(result.profile, result.faceAnalysis);
  if (!stillCurrent()) return;

  try {
    setSimulationStatus("After画像を生成しています…");
    setSimulationProgress(0);
    let generatedImage;
    if (result.profile.imageEngine === "gemini") {
      const generated = await createGeminiAfterImage(result);
      generatedImage = generated.image;
      result.generationModel = generated.model;
      result.generationStatus = "gemini";
    } else {
      generatedImage = createAfterImage(result.profile);
      result.generationModel = "local-canvas";
      result.generationStatus = "local";
    }
    if (!stillCurrent()) return;
    result.afterImage = generatedImage;
    // Every non-front request must use this exact front result as its
    // identity and appearance anchor. Never let a direction request fall
    // back to the original Before image or a different generated image.
    result.canonicalAfterImage = generatedImage;
    let generatedViews = { front: generatedImage };
    if (hasGuidedScan) {
      setSimulationStatus("正面のAfter画像が完成しました。残りの方向を順番に生成しています…");
      generatedViews = await generateDirectionalAfterImages(result, generatedImage, setSimulationProgress);
    } else {
      setSimulationStatus("正面のAfter画像を表示しています…");
      setSimulationProgress(1, 1);
    }
    if (!stillCurrent()) return;
    const missingDirections = hasGuidedScan ? getSimulationDirections().filter(direction => !generatedViews[direction]) : [];
    result.missingDirections = missingDirections;
    setSimulationStatus(missingDirections.length ? "一部の方向を生成できませんでした。" : "正面のAfter画像を表示しています…");
    renderDirectionalAfterViewer(afterImage, generatedImage, result, generatedViews);
    renderDirectionalBeforeViewer(beforeImage, result);
    result.afterFaceAnalysis = await analyzeFaceImage(generatedImage);
    if (!stillCurrent()) return;
    renderFaceScoreComparison(result.faceAnalysis, result.afterFaceAnalysis);
    analysisText.textContent = appendFaceScoreComparison(
      appendFaceAnalysis(result.analysis, result.faceAnalysis),
      result.faceAnalysis,
      result.afterFaceAnalysis
    );
    if (missingDirections.length) {
      const labels = {left45:"左45°",right45:"右45°",left90:"左真横",right90:"右真横",up:"上",down:"下"};
      const failed = missingDirections.map(direction=>labels[direction]||direction).join("、");
      setSimulationStatus(`一部完了：${failed}の生成に失敗しました。各方向は1回再試行済みです。新しいシミュレーションで再度お試しください。`);
      showSimulationError(`生成できなかった方向：${failed}。該当タブにはスキャン画像を表示します。`);
    } else setSimulationStatus("シミュレーションが完了しました。");
    setSimulationProgress(
      hasGuidedScan ? getSimulationDirections().length : 1,
      hasGuidedScan ? getSimulationDirections().length : 1
    );
  } catch (error) {
    if (!stillCurrent()) return;
    if ([403, 429].includes(Number(error?.status))) throw error;
    console.error(error);
    const localImage = createAfterImage(result.profile);
    result.afterImage = localImage;
    result.generationModel = "local-canvas-fallback";
    result.generationStatus = "fallback";
    result.afterFaceAnalysis = { ok: false, message: "Gemini生成失敗のためAfterスコアは算出していません。" };
    renderFaceScoreComparison(result.faceAnalysis, result.afterFaceAnalysis);
    afterImage.innerHTML = `
      <div class="gemini-error">
        <strong>Gemini生成に失敗しました。</strong>
        <span>${escapeText(error.message)}</span>
        <small>下には確認用としてローカル簡易生成の画像を表示しています。</small>
      </div>
      <div class="after-fallback-image"></div>
    `;
    renderDirectionalAfterViewer(afterImage.querySelector(".after-fallback-image"), localImage, result, { front: localImage });
    renderDirectionalBeforeViewer(beforeImage, result);
    showSimulationError(`After画像の生成に失敗しました。${error?.message || "通信状態やAPIの利用状況を確認してください。"}`);
  }

  result.beforeScore = result.faceAnalysis?.ok ? result.faceAnalysis.metrics.balanceScore : null;
  result.afterScore = result.afterFaceAnalysis?.ok ? result.afterFaceAnalysis.metrics.balanceScore : null;
  result.analysisText = analysisText.textContent;
  result.clinicNames = result.hospitals.map((hospital) => hospital.name);
  result.generationModel ||= "unknown";
  result.generationStatus ||= "unknown";

  hospitalList.innerHTML = result.hospitals.length
    ? result.hospitals.map((hospital) => `
      <article class="hospital-card">
        <h4>${hospital.name}</h4>
        <p class="hospital-match"><strong>一致理由</strong> ${hospital.matchReasons.join(" / ")}</p>
        <div class="tags">
          ${hospital.tags.map((tag) => `<span class="tag">${tag}</span>`).join("")}
        </div>
        <p class="hospital-detail"><strong>所在地</strong>${hospital.address}</p>
        <p class="hospital-detail"><strong>診療時間</strong>${hospital.hours}</p>
        <div class="doctor-info">
          <p class="doctor-heading">医師候補（指名可否を要確認）</p>
          <p><strong>${hospital.doctor.name}</strong> <span>${hospital.doctor.title}</span></p>
          <p><b>得意分野</b>${hospital.doctor.specialties.length ? hospital.doctor.specialties.join("・") : "公式プロフィール参照"}</p>
          <p><b>資格</b>${hospital.doctor.qualifications.length ? hospital.doctor.qualifications.join("・") : "公式プロフィールで個別確認"}</p>
          <a href="${hospital.doctor.sourceUrl}" target="_blank" rel="noopener noreferrer">医師の公式情報</a>
        </div>
        <div class="case-info">
          <p class="doctor-heading">公式症例・施術件数</p>
          <p>${hospital.cases.summary}</p>
          <p class="case-meta">${hospital.cases.scope} / ${hospital.cases.period}</p>
          <a href="${hospital.cases.sourceUrl}" target="_blank" rel="noopener noreferrer">公式症例を確認</a>
        </div>
        <p class="small">${hospital.description}</p>
        <div class="hospital-links">
          <a href="${hospital.sourceUrl}" target="_blank" rel="noopener noreferrer">公式院ページ</a>
          <a href="${hospital.priceUrl}" target="_blank" rel="noopener noreferrer">公式料金表</a>
        </div>
        <p class="verified-date">公式情報の確認日：${hospital.verifiedAt}</p>
      </article>
    `).join("")
    : `<div class="clinic-empty">入力した地域に登録済みのクリニックがありません。現在は東京・大阪・神奈川・愛知・福岡・北海道・宮城の公式情報に対応しています。</div>`;
  document.getElementById("clinic-summary").textContent = createClinicSummary(result.profile);
  saveButton.disabled = false;
  // After generation, show the actual Before / After image comparison.
  scrollToSimulationResult(comparisonPanel || beforeImage || resultPanel, "start");
}

async function generateDirectionalAfterImages(result, frontImage, onProgress = () => {}) {
  const configuredDirections = getSimulationDirections();
  const directions = ["front", ...configuredDirections.filter((direction) => direction !== "front")];
  const canonicalAfterImage = result.canonicalAfterImage || frontImage;
  const generated = { front: canonicalAfterImage };
  let completed = 1;
  onProgress(completed, directions.length);
  if (result.profile.imageEngine !== "gemini") {
    onProgress(directions.length, directions.length);
    return generated;
  }

  const entries = [];
  for (const direction of directions.slice(1)) {
    try {
      const directionalResult = await createGeminiAfterImage(result, canonicalAfterImage, direction);
      entries.push([direction, directionalResult.image]);
    } catch (error) {
      console.error(`Directional simulation failed (${direction})`, error);
      // Avoid losing a side view because several large Gemini requests were
      // sent at once. Retry once after the previous request has settled.
      try {
        await new Promise((resolve) => setTimeout(resolve, 500));
        const retryResult = await createGeminiAfterImage(result, canonicalAfterImage, direction);
        entries.push([direction, retryResult.image]);
      } catch (retryError) {
        console.error(`Directional simulation retry failed (${direction})`, retryError);
        entries.push([direction, null]);
      }
    }
    completed += 1;
    onProgress(completed, directions.length);
  }
  entries.forEach(([direction, image]) => {
    if (image) generated[direction] = image;
  });
  return generated;
}

function renderDirectionalAfterViewer(container, frontImage, result, generated = { front: frontImage }) {
  const views = result.faceAnalysis?.scan?.views || {};
  const hasGuidedScan = result.faceAnalysis?.scan?.completed === true;
  const labels = { front: "正面", left45: "左45°", right45: "右45°", left90: "左真横", right90: "右真横", up: "上", down: "下" };
  const icons = { front: "◎", left45: "↖", right45: "↗", left90: "←", right90: "→", up: "↑", down: "↓" };
  const scanKeys = { front: ["front"], left45: ["left45"], right45: ["right45"], left90: ["left90"], right90: ["right90"], up: ["up"], down: ["down"] };
  container.innerHTML = `
    <div class="directional-after-viewer${hasGuidedScan ? "" : " front-only-result"}">
      <div class="directional-after-stage">
        <img class="directional-after-image" src="${frontImage}" alt="シミュレーション後の${labels.front}画像">
        <p class="directional-after-status" aria-live="polite">正面のAfter画像</p>
        <div class="directional-after-controls" role="tablist" aria-label="表示方向">
          <button type="button" class="directional-after-tab direction-left90" data-direction="left90" role="tab" aria-selected="false"><span class="directional-after-icon" aria-hidden="true">${icons.left90}</span><span class="directional-after-label">${labels.left90}</span></button>
          <button type="button" class="directional-after-tab direction-left45" data-direction="left45" role="tab" aria-selected="false"><span class="directional-after-icon" aria-hidden="true">${icons.left45}</span><span class="directional-after-label">${labels.left45}</span></button>
          <button type="button" class="directional-after-tab direction-up" data-direction="up" role="tab" aria-selected="false"><span class="directional-after-icon" aria-hidden="true">${icons.up}</span><span class="directional-after-label">${labels.up}</span></button>
          <button type="button" class="directional-after-tab direction-front is-active" data-direction="front" role="tab" aria-selected="true"><span class="directional-after-icon" aria-hidden="true">${icons.front}</span><span class="directional-after-label">${labels.front}</span></button>
          <button type="button" class="directional-after-tab direction-down" data-direction="down" role="tab" aria-selected="false"><span class="directional-after-icon" aria-hidden="true">${icons.down}</span><span class="directional-after-label">${labels.down}</span></button>
          <button type="button" class="directional-after-tab direction-right45" data-direction="right45" role="tab" aria-selected="false"><span class="directional-after-icon" aria-hidden="true">${icons.right45}</span><span class="directional-after-label">${labels.right45}</span></button>
          <button type="button" class="directional-after-tab direction-right90" data-direction="right90" role="tab" aria-selected="false"><span class="directional-after-icon" aria-hidden="true">${icons.right90}</span><span class="directional-after-label">${labels.right90}</span></button>
        </div>
      </div>
    </div>`;
  const image = container.querySelector(".directional-after-image");
  const status = container.querySelector(".directional-after-status");
  const tabs = container.querySelectorAll(".directional-after-tab");
  const allowedDirections = new Set(hasGuidedScan ? getSimulationDirections() : ["front"]);
  tabs.forEach((tab) => { if (!allowedDirections.has(tab.dataset.direction)) tab.remove(); });
  // Direction buttons are a result of a completed guided scan, not of the
  // plan label alone. A free-plan scan still has only the front direction,
  // while paid/trial scans retain all directions returned by the server policy.
  if (!hasGuidedScan || allowedDirections.size <= 1) {
    container.querySelector(".directional-after-controls")?.remove();
    container.querySelector(".directional-after-status").textContent = "正面のAfter画像";
  }
  const availableTabs = container.querySelectorAll(".directional-after-tab");
  availableTabs.forEach((tab) => tab.addEventListener("click", async () => {
    const direction = tab.dataset.direction;
    tabs.forEach((item) => {
      const active = item === tab;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-selected", String(active));
    });
    if (generated[direction]) {
      image.src = generated[direction];
      image.alt = `シミュレーション後の${labels[direction]}画像`;
      status.textContent = `${labels[direction]}のAfter画像`;
      document.dispatchEvent(new CustomEvent("after-direction-change", { detail: { direction } }));
      return;
    }
    const scanImage = scanKeys[direction]?.map((key) => views[key]?.imageData).find(Boolean) || views.front?.imageData;
    image.src = scanImage;
    image.alt = `${labels[direction]}のスキャン画像`;
    status.textContent = `${labels[direction]}の生成に失敗したためスキャン画像を表示しています`;
    document.dispatchEvent(new CustomEvent("after-direction-change", { detail: { direction } }));
  }));
}

function renderDirectionalBeforeViewer(container, result) {
  const views = result.faceAnalysis?.scan?.views || {};
  const hasGuidedScan = result.faceAnalysis?.scan?.completed === true;
  const labels = { front: "正面", left45: "左45°", right45: "右45°", left90: "左真横", right90: "右真横", up: "上", down: "下" };
  const scanKeys = { front: ["front"], left45: ["left45"], right45: ["right45"], left90: ["left90"], right90: ["right90"], up: ["up"], down: ["down"] };
  const imageMap = Object.fromEntries(Object.entries(scanKeys).map(([direction, keys]) => [
    direction,
    keys.map((key) => views[key]?.imageData).find(Boolean) || views.front?.imageData || result.beforeImage
  ]));
  const initialImage = imageMap.front || result.beforeImage;
  container.innerHTML = `
    <div class="directional-after-viewer directional-before-viewer${hasGuidedScan ? "" : " front-only-result"}">
      <div class="directional-after-stage">
        <img class="directional-after-image" src="${initialImage}" alt="シミュレーション前の${labels.front}画像">
        <p class="directional-after-status" aria-live="polite">正面のBefore画像（スキャン画像）</p>
      </div>
    </div>`;
  const image = container.querySelector(".directional-after-image");
  const status = container.querySelector(".directional-after-status");
  const setDirection = (direction) => {
    image.src = imageMap[direction] || initialImage;
    image.alt = `シミュレーション前の${labels[direction]}画像`;
    status.textContent = `${labels[direction]}のBefore画像（スキャン画像）`;
  };
  container._beforeDirectionHandler?.();
  const syncHandler = (event) => setDirection(event.detail?.direction || "front");
  document.addEventListener("after-direction-change", syncHandler);
  container._beforeDirectionHandler = () => document.removeEventListener("after-direction-change", syncHandler);
}

async function analyzeSelectedFace() {
  if (analyzedImageData === selectedImageData && latestFaceAnalysis) {
    return latestFaceAnalysis;
  }

  if (!window.FaceBalanceAnalyzer) {
    return { ok: false, message: "顔解析機能を読み込めませんでした。" };
  }

  scanSteps.innerHTML = '<span class="active">顔ランドマークモデルを準備中</span>';
  scanPanel.classList.add("is-scanning");

  const analysisGeneration = privacyGeneration;
  const imageData = selectedImageData;
  const analysis = await analyzeFaceImage(imageData);
  if (analysisGeneration !== privacyGeneration || imageData !== selectedImageData) return null;
  latestFaceAnalysis = analysis;
  analyzedImageData = imageData;
  return latestFaceAnalysis;
}

async function analyzeFaceImage(imageData) {
  if (!window.FaceBalanceAnalyzer) {
    return { ok: false, message: "顔解析機能を読み込めませんでした。" };
  }

  let timeoutId = null;
  try {
    return await Promise.race([
      window.FaceBalanceAnalyzer.analyze(imageData),
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error("顔解析の読み込みがタイムアウトしました。")), 30000);
      })
    ]);
  } catch (error) {
    console.warn("Face landmark analysis failed", error);
    return { ok: false, message: error.message || "顔ランドマークを検出できませんでした。" };
  } finally {
    clearTimeout(timeoutId);
  }
}

function renderFaceScoreComparison(beforeAnalysis, afterAnalysis) {
  faceScorePanel.classList.remove("hidden");
  renderScoreValue(beforeScoreValue, beforeScoreLabel, beforeAnalysis, "顔解析後に表示");
  renderScoreValue(afterScoreValue, afterScoreLabel, afterAnalysis, "After画像を解析中");
  scoreDelta.classList.remove("is-positive");

  if (!beforeAnalysis?.ok) {
    scoreDelta.textContent = "Before解析なし";
    return;
  }

  if (!afterAnalysis) {
    scoreDelta.textContent = "After解析中";
    return;
  }

  if (!afterAnalysis.ok) {
    scoreDelta.textContent = "After解析なし";
    return;
  }

  const difference = afterAnalysis.metrics.balanceScore - beforeAnalysis.metrics.balanceScore;
  if (difference > 0) {
    scoreDelta.textContent = `+${difference}ポイント`;
    scoreDelta.classList.add("is-positive");
  } else if (difference < 0) {
    scoreDelta.textContent = `${difference}ポイント`;
  } else {
    scoreDelta.textContent = "同じスコア";
  }
}

function renderScoreValue(valueElement, labelElement, analysis, pendingLabel) {
  if (!analysis) {
    valueElement.textContent = "--";
    labelElement.textContent = pendingLabel;
    return;
  }

  if (!analysis.ok) {
    valueElement.textContent = "--";
    labelElement.textContent = analysis.message || "スコアを算出できませんでした";
    return;
  }

  valueElement.textContent = analysis.metrics.balanceScore;
  labelElement.textContent = analysis.metrics.balanceScoreLabel;
}

function appendFaceAnalysis(text, faceAnalysis) {
  if (!faceAnalysis?.ok) {
    return `${text} 顔バランス解析：${faceAnalysis?.message || "解析結果を取得できませんでした。"}`;
  }

  const metrics = faceAnalysis.metrics;
  const scanText = faceAnalysis.scan?.completed ? `${faceAnalysis.scan.viewCount}方向のガイド式スキャンで正面位置を確認しました。` : "";
  return `${text} ${scanText}顔ランドマーク${metrics.landmarkCount}点を検出しました。顔の縦横比は${metrics.faceAspect}（${metrics.faceAspectLabel}）、目幅比${metrics.eyeWidthRatio}%、鼻幅比${metrics.noseWidthRatio}%、口幅比${metrics.mouthWidthRatio}%です。これらは2D写真上の参考値であり、骨格測定や医療診断ではありません。`;
}

function appendFaceScoreComparison(text, beforeAnalysis, afterAnalysis) {
  if (!beforeAnalysis?.ok || !afterAnalysis?.ok) {
    return text;
  }

  const beforeScore = beforeAnalysis.metrics.balanceScore;
  const afterScore = afterAnalysis.metrics.balanceScore;
  const difference = afterScore - beforeScore;
  const differenceText = difference > 0
    ? `プラス${difference}ポイント`
    : difference < 0
      ? `マイナス${Math.abs(difference)}ポイント`
      : "同じ点数";
  return `${text} 顔バランススコアはBefore ${beforeScore}点、After ${afterScore}点で、幾何比率上の差は${differenceText}です。点数は容姿の優劣や施術効果を表すものではありません。`;
}

function runScanAnimation(profile, faceAnalysis) {
  const animationGeneration = privacyGeneration;
  if (!scanPanel || !scanSteps) {
    return Promise.resolve();
  }

  const designLabels = createDesignLabels(profile);
  const partLabels = [
    { key: "eye", label: designLabels.eye, suffix: "を解析" },
    { key: "nose", label: designLabels.nose, suffix: "を反映" },
    { key: "face", label: designLabels.face, suffix: "を調整" },
    { key: "mouth", label: designLabels.mouth, suffix: "を反映" },
    { key: "forehead", label: designLabels.forehead, suffix: "を確認" }
  ];
  const labels = faceAnalysis?.ok
    ? createFaceScanLabels(faceAnalysis.metrics)
    : [faceAnalysis?.message || "顔位置を確認できませんでした"];
  if (faceAnalysis?.scan?.completed) {
    labels.unshift(`${faceAnalysis.scan.viewCount}方向スキャンで正面位置を確認`);
  }
  labels.push(`性別：${genderLabels[profile.gender] || "未指定"}として生成`);

  partLabels.forEach((part) => {
    if (profile[part.key] !== "none" || profile.custom?.[part.key]) {
      labels.push(part.label + part.suffix);
    }
  });

  labels.push("生成方針：" + (priorityLabels[profile.priority] || "自然さを重視"));
  labels.push("変化強度 " + profile.strength + "% でAfter設計");
  scanSteps.innerHTML = labels.map((label, index) => '<span class="' + (index === 0 ? 'active' : '') + '">' + label + '</span>').join("");
  scanPanel.classList.add("is-scanning");

  return new Promise((resolve) => {
    let index = 0;
    const timer = setInterval(() => {
      if (animationGeneration !== privacyGeneration) {
        clearInterval(timer);
        resolve();
        return;
      }
      index += 1;
      const items = scanSteps.querySelectorAll("span");
      items.forEach((item, itemIndex) => {
        item.classList.toggle("active", itemIndex === Math.min(index, items.length - 1));
        item.classList.toggle("done", itemIndex < index);
      });

      if (index >= items.length) {
        clearInterval(timer);
        scanPanel.classList.remove("is-scanning");
        resolve();
      }
    }, 360);
  });
}
function createFaceScanLabels(metrics) {
  return [
    `顔ランドマーク ${metrics.landmarkCount}点を検出`,
    `顔の縦横比 ${metrics.faceAspect}（${metrics.faceAspectLabel}）`,
    `目幅比 ${metrics.eyeWidthRatio}%・鼻幅比 ${metrics.noseWidthRatio}%`,
    `口幅比 ${metrics.mouthWidthRatio}%・中心線ずれ ${metrics.centerOffsetRatio}%`,
    `${metrics.poseLabel}・目線傾き ${Math.abs(metrics.eyeTiltDegrees)}°`
  ];
}

async function createGeminiAfterImage(result, sourceImage = selectedImageData, viewDirection = "front") {
  if (location.protocol === "file:") {
    throw new Error("Gemini生成はローカルサーバー起動時のみ使えます。");
  }

  const canonicalSource = viewDirection === "front"
    ? sourceImage
    : result.canonicalAfterImage || sourceImage;
  const preparedImage = await resizeImageForGemini(canonicalSource);
  const scanViews = result.faceAnalysis?.scan?.views || {};
  const scanReferenceEntries = Object.entries(scanViews).flatMap(([direction, view]) => {
    const imageData = view?.imageData || view?.burstFrames?.find((frame) => frame?.imageData)?.imageData;
    return imageData ? [{ direction, imageData }] : [];
  }).slice(0, 7);
  const scanReferences = (await Promise.all(scanReferenceEntries.map(async ({ direction, imageData }) => {
    const prepared = await resizeImageForGemini(imageData);
    return { direction, image: prepared.data };
  }))).filter(Boolean);
  const response = await window.AppAuth.fetch("/api/gemini-edit", {
    preserveSessionOnForbidden: true,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      operationId: result.operationId,
      image: preparedImage.data,
      scanReferences,
      aspectRatio: preparedImage.aspectRatio,
      requestText: result.requestText,
      viewDirection,
      profile: result.profile,
      labels: result.designLabels,
      faceAnalysis: result.faceAnalysis?.ok ? result.faceAnalysis.metrics : null
    })
  });

  const data = await response.json();

  if (!response.ok) {
    const error = new Error(data.detail || data.error || "Gemini生成に失敗しました。");
    error.status = response.status;
    error.usage = data.usage;
    throw error;
  }

  if (typeof data.image !== "string" || !data.image.startsWith("data:image/")) {
    throw new Error("Gemini APIから画像が返されませんでした。");
  }

  return {
    image: data.image,
    model: data.model || "gemini"
  };
}


function resizeImageForGemini(imageData) {
  return new Promise((resolve, reject) => {
    const image = new Image();

    image.addEventListener("load", () => {
      const isMobile = window.matchMedia("(max-width: 700px)").matches || /iPhone|iPad|Android/i.test(navigator.userAgent);
      const isStrongChange = Number(changeStrengthInput.value) >= 60;
      const maxSize = isMobile ? 480 : isStrongChange ? 720 : 800;
      const jpegQuality = isMobile ? 0.62 : 0.74;
      const sourceWidth = image.naturalWidth;
      const sourceHeight = image.naturalHeight;
      const scale = Math.min(1, maxSize / Math.max(sourceWidth, sourceHeight));
      const outputWidth = Math.max(1, Math.round(sourceWidth * scale));
      const outputHeight = Math.max(1, Math.round(sourceHeight * scale));
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");

      canvas.width = outputWidth;
      canvas.height = outputHeight;
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, sourceWidth, sourceHeight, 0, 0, outputWidth, outputHeight);

      const ratio = sourceWidth / sourceHeight;
      const aspectRatio = ratio > 1.15 ? "4:3" : ratio < 0.87 ? "3:4" : "1:1";
      resolve({ data: canvas.toDataURL("image/jpeg", jpegQuality), aspectRatio });
    });

    image.addEventListener("error", () => reject(new Error("画像の軽量化に失敗しました。iPhoneの場合は、写真設定を『互換性優先』にするか、カメラで撮影して試してください。")));
    image.src = imageData;
  });
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function createAfterImage(profile) {
  const sourceImage = imagePreview.querySelector("img");
  const sourceRatio = sourceImage.naturalWidth / sourceImage.naturalHeight;
  const maxSize = 720;
  const width = sourceRatio >= 1 ? maxSize : Math.max(1, Math.round(maxSize * sourceRatio));
  const height = sourceRatio >= 1 ? Math.max(1, Math.round(maxSize / sourceRatio)) : maxSize;
  const baseCanvas = createCroppedCanvas(sourceImage, width, height);
  const warpedCanvas = warpFaceImage(baseCanvas, profile);
  const finalCanvas = applyBeautyFinish(warpedCanvas, profile);

  return finalCanvas.toDataURL("image/png");
}

function createCroppedCanvas(sourceImage, width, height) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const sourceRatio = sourceImage.naturalWidth / sourceImage.naturalHeight;
  const canvasRatio = width / height;
  let drawWidth = width;
  let drawHeight = height;
  let drawX = 0;
  let drawY = 0;

  canvas.width = width;
  canvas.height = height;

  if (sourceRatio > canvasRatio) {
    drawHeight = height;
    drawWidth = height * sourceRatio;
    drawX = (width - drawWidth) / 2;
  } else {
    drawWidth = width;
    drawHeight = width / sourceRatio;
    drawY = (height - drawHeight) / 2;
  }

  context.fillStyle = "#fff7f9";
  context.fillRect(0, 0, width, height);
  context.drawImage(sourceImage, drawX, drawY, drawWidth, drawHeight);

  return canvas;
}

function warpFaceImage(sourceCanvas, profile) {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const sourceContext = sourceCanvas.getContext("2d");
  const sourceData = sourceContext.getImageData(0, 0, width, height);
  const outputCanvas = document.createElement("canvas");
  const outputContext = outputCanvas.getContext("2d");
  const outputData = outputContext.createImageData(width, height);
  const strength = profile.strength / 100;
  const faceCenterX = width * 0.5;
  const eyeY = height * 0.38;
  const noseY = height * 0.5;
  const jawY = height * 0.65;
  const chinY = height * 0.78;

  outputCanvas.width = width;
  outputCanvas.height = height;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sampleX = x;
      let sampleY = y;
      const side = x < faceCenterX ? -1 : 1;
      const jawPower = getEllipsePower(x, y, faceCenterX, jawY, width * 0.39, height * 0.31);
      const cheekPower = getEllipsePower(x, y, faceCenterX, height * 0.55, width * 0.36, height * 0.24);
      const nosePower = getEllipsePower(x, y, faceCenterX, noseY, width * 0.18, height * 0.24);
      const chinPower = getEllipsePower(x, y, faceCenterX, chinY, width * 0.24, height * 0.15);
      const leftEyePower = getEllipsePower(x, y, width * 0.38, eyeY, width * 0.13, height * 0.08);
      const rightEyePower = getEllipsePower(x, y, width * 0.62, eyeY, width * 0.13, height * 0.08);
      const eyePower = leftEyePower + rightEyePower;

      const jawAmount = getFaceAmount(profile.face) * strength;
      const eyeAmount = getEyeAmount(profile.eye) * strength;
      const noseAmount = getNoseAmount(profile.nose) * strength;
      const styleAmount = getStyleAmount(profile.style) * strength;

      sampleX = faceCenterX + (sampleX - faceCenterX) / (1 - (jawPower + cheekPower * 0.7) * jawAmount);
      sampleY = chinY + (sampleY - chinY) / (1 + chinPower * jawAmount * 0.22);

      if (profile.eye === "cat" && eyePower > 0) {
        sampleX -= side * eyePower * 18 * strength;
        sampleY += side * eyePower * 8 * strength;
      } else if (profile.eye === "soft" && eyePower > 0) {
        sampleY -= eyePower * 12 * strength;
      } else {
        sampleY = eyeY + (sampleY - eyeY) / (1 + eyePower * eyeAmount);
      }

      sampleX = faceCenterX + (sampleX - faceCenterX) / (1 - nosePower * noseAmount);

      if (profile.style === "doll" || profile.style === "kawaii") {
        sampleY = eyeY + (sampleY - eyeY) / (1 + eyePower * styleAmount);
        sampleX = faceCenterX + (sampleX - faceCenterX) / (1 - jawPower * styleAmount * 0.4);
      }

      if (profile.style === "cool") {
        sampleX = faceCenterX + (sampleX - faceCenterX) / (1 - cheekPower * styleAmount * 0.5);
      }

      copyPixel(sourceData, outputData, sampleX, sampleY, x, y, width, height);
    }
  }

  outputContext.putImageData(outputData, 0, 0);
  return outputCanvas;
}

function applyBeautyFinish(sourceCanvas, profile) {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");

  canvas.width = width;
  canvas.height = height;

  context.filter = getStyleFilter(profile.style);
  context.drawImage(sourceCanvas, 0, 0);
  context.filter = "none";

  context.globalAlpha = 0.08 + profile.strength * 0.02;
  context.filter = "blur(5px)";
  context.drawImage(sourceCanvas, 0, 0);
  context.filter = "none";
  context.globalAlpha = 1;

  drawMakeup(context, profile, width, height);
  drawBadge(context, optionLabels.style[profile.style], width - 145, height - 42);

  return canvas;
}

function getFaceAmount(faceType) {
  const amounts = {
    none: 0,
    vline: 0.13,
    oval: 0.09,
    sharp: 0.11,
    natural: 0.06
  };
  return amounts[faceType] ?? 0;
}

function getEyeAmount(eyeType) {
  const amounts = {
    none: 0,
    wide: 0.13,
    cat: 0.09,
    soft: 0.08,
    natural: 0.05
  };
  return amounts[eyeType] ?? 0;
}

function getNoseAmount(noseType) {
  const amounts = {
    none: 0,
    high: 0.08,
    small: 0.1,
    sharp: 0.11,
    natural: 0.04
  };
  return amounts[noseType] ?? 0;
}

function getStyleAmount(styleType) {
  const amounts = {
    none: 0,
    kawaii: 0.08,
    cool: 0.07,
    korean: 0.08,
    doll: 0.1,
    natural: 0.05
  };
  return amounts[styleType] ?? 0;
}

function getStyleFilter(styleType) {
  const filters = {
    none: "brightness(1.04) contrast(1.01) saturate(1.01)",
    kawaii: "brightness(1.08) contrast(1.02) saturate(1.05)",
    cool: "brightness(1.04) contrast(1.06) saturate(0.98)",
    korean: "brightness(1.09) contrast(1.02) saturate(1.02)",
    doll: "brightness(1.1) contrast(1.03) saturate(1.06)",
    natural: "brightness(1.06) contrast(1.02) saturate(1.03)"
  };
  return filters[styleType];
}

function drawMakeup(context, profile, width, height) {
  const strength = profile.strength / 100;
  const eyeY = height * 0.38;

  context.save();
  context.globalCompositeOperation = "source-over";

  drawEyeMakeup(context, width * 0.38, eyeY, profile, strength);
  drawEyeMakeup(context, width * 0.62, eyeY, profile, strength);
  drawNoseHighlight(context, profile, width, height, strength);
  drawLipTint(context, profile, width, height, strength);
  drawContourShadow(context, profile, width, height, strength);

  context.restore();
}

function drawEyeMakeup(context, x, y, profile, strength) {
  const eyeWidth = profile.eye === "cat" ? 58 : 50;
  const eyeHeight = profile.eye === "wide" || profile.style === "doll" ? 15 : 11;

  context.globalAlpha = 0.035 + strength * 0.035;
  context.fillStyle = profile.style === "cool" ? "#2b2630" : "#8a3c55";
  context.beginPath();
  context.ellipse(x, y, eyeWidth, eyeHeight, 0, 0, Math.PI * 2);
  context.fill();

  context.globalAlpha = 0.12 + strength * 0.08;
  context.strokeStyle = profile.style === "cool" ? "#19171d" : "#4a2430";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x - eyeWidth * 0.58, y + 2);
  context.quadraticCurveTo(x, y - eyeHeight * 0.7, x + eyeWidth * 0.58, y + 1);
  context.stroke();
}

function drawNoseHighlight(context, profile, width, height, strength) {
  const centerX = width * 0.5;
  const startY = height * 0.39;
  const endY = height * 0.62;

  context.globalAlpha = 0.08 + strength * 0.08;
  context.strokeStyle = "rgba(255,255,255,0.95)";
  context.lineWidth = profile.nose === "high" ? 8 : 5;
  context.beginPath();
  context.moveTo(centerX, startY);
  context.quadraticCurveTo(centerX + 10, height * 0.5, centerX, endY);
  context.stroke();

  context.globalAlpha = 0.035 + strength * 0.04;
  context.strokeStyle = "rgba(90,55,45,0.55)";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(centerX - 36, height * 0.43);
  context.lineTo(centerX - 20, height * 0.6);
  context.moveTo(centerX + 36, height * 0.43);
  context.lineTo(centerX + 20, height * 0.6);
  context.stroke();
}

function drawLipTint(context, profile, width, height, strength) {
  const color = profile.style === "cool" ? "#9f3a46" : "#d94c67";

  context.globalAlpha = 0.04 + strength * 0.05;
  context.fillStyle = color;
  context.beginPath();
  context.ellipse(width * 0.5, height * 0.68, width * 0.075, height * 0.018, 0, 0, Math.PI * 2);
  context.fill();
}

function drawContourShadow(context, profile, width, height, strength) {
  context.globalAlpha = 0.035 + strength * 0.035;
  context.strokeStyle = "rgba(75,45,50,0.55)";
  context.lineWidth = 7;
  context.beginPath();
  context.moveTo(width * 0.29, height * 0.55);
  context.quadraticCurveTo(width * 0.34, height * 0.72, width * 0.46, height * 0.8);
  context.moveTo(width * 0.71, height * 0.55);
  context.quadraticCurveTo(width * 0.66, height * 0.72, width * 0.54, height * 0.8);
  context.stroke();
}

function getEllipsePower(x, y, centerX, centerY, radiusX, radiusY) {
  const dx = (x - centerX) / radiusX;
  const dy = (y - centerY) / radiusY;
  const distance = dx * dx + dy * dy;

  if (distance >= 1) {
    return 0;
  }

  return (1 - distance) * (1 - distance);
}

function copyPixel(sourceData, outputData, sourceX, sourceY, targetX, targetY, width, height) {
  const safeX = Math.max(0, Math.min(width - 1, Math.round(sourceX)));
  const safeY = Math.max(0, Math.min(height - 1, Math.round(sourceY)));
  const sourceIndex = (safeY * width + safeX) * 4;
  const targetIndex = (targetY * width + targetX) * 4;

  outputData.data[targetIndex] = sourceData.data[sourceIndex];
  outputData.data[targetIndex + 1] = sourceData.data[sourceIndex + 1];
  outputData.data[targetIndex + 2] = sourceData.data[sourceIndex + 2];
  outputData.data[targetIndex + 3] = sourceData.data[sourceIndex + 3];
}

function drawBadge(context, text, x, y) {
  context.save();
  context.font = "bold 19px sans-serif";
  context.textAlign = "center";
  context.fillStyle = "rgba(255, 255, 255, 0.86)";
  roundRectPath(context, x - 82, y - 22, 164, 44, 22);
  context.fill();
  context.fillStyle = "#b93f56";
  context.fillText(text, x, y + 7);
  context.restore();
}

function roundRectPath(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

window.AccountData.init({
  readSettings: () => ({ requestText: requestTextInput.value.trim(), profile: readProfile() })
});

window.addEventListener("app-locked", () => {
  setInputStep("capture", { focus: false });
  privacyGeneration++;
  stopCamera();
  resetGuidedScan();
  cameraPreview.srcObject = null;
  captureCanvas.width = captureCanvas.width;
  selectedImageData = "";
  analyzedImageData = "";
  latestFaceAnalysis = null;
  latestResult = null;
  faceImageInput.value = "";
  openCropButton.hidden = true;
  openCropButton.disabled = true;
  requestTextInput.value = "";
  imagePreview.replaceChildren();
  beforeImage.replaceChildren();
  afterImage.replaceChildren();
  historyList?.replaceChildren();
  hospitalList.replaceChildren();
  analysisText.textContent = "";
  document.getElementById("clinic-summary").textContent = "";
  scanSteps.replaceChildren();
  scanPanel.classList.remove("is-scanning");
  faceScorePanel.classList.add("hidden");
  for (const element of [beforeScoreValue, beforeScoreLabel, afterScoreValue, afterScoreLabel, scoreDelta]) {
    element.textContent = "";
  }
  resultContent.classList.add("hidden");
  emptyResult.classList.remove("hidden");
  saveButton.disabled = true;
});
