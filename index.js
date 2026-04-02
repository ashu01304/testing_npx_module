import { WebLLM } from "web-llm-runner";

// Initialize the model
const model = new WebLLM();

const availableModels = model.models_available;
let selectedModel = "Llama-3.1-8B-Instruct-q4f32_1-1k";
let activeModelId = null;

// Display persisted chat history correctly (if returning to the page)
const chatBox = document.getElementById("chat-box");
if (chatBox) {
  model.loadContext().forEach(message => {
    if (message.role === "assistant" && message.content === "typing...") return; // Skip temporary states
    appendMessage(message);
  });
}

function setStatus(message) {
  const status = document.getElementById("download-status");
  status.classList.remove("hidden");
  status.textContent = message;
}

function clearStatus() {
  document.getElementById("download-status").classList.add("hidden");
  document.getElementById("download-status").textContent = "";
}

async function getDownloadedModels() {
  const downloaded = [];
  for (const modelId of availableModels) {
    try {
      if (await model.local_model_available(modelId)) {
        downloaded.push(modelId);
      }
    } catch (err) {
      console.error(`Failed to check cache for ${modelId}`, err);
    }
  }
  return downloaded;
}

async function refreshDownloadedModels() {
  const listEl = document.getElementById("downloaded-models");
  listEl.innerHTML = "<p class='status-text'>Checking downloaded models...</p>";

  const downloadedModels = await getDownloadedModels();

  if (downloadedModels.length === 0) {
    listEl.innerHTML = "<p class='status-text'>No models are currently cached.</p>";
    return;
  }

  listEl.innerHTML = "";
  downloadedModels.forEach((modelId) => {
    const item = document.createElement("div");
    item.className = "download-item";

    const name = document.createElement("div");
    name.className = "model-name";
    name.textContent = modelId;

    const actions = document.createElement("div");
    actions.className = "model-actions";

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", async () => {
      deleteButton.disabled = true;
      setStatus(`Deleting ${modelId}...`);
      try {
        await model.delete_model(modelId);
        let finalStatus;
        if (activeModelId === modelId) {
          finalStatus = `Deleted cached files for ${modelId}. The current session can keep using the loaded model until you reload it.`;
        } else {
          finalStatus = `Deleted ${modelId}`;
        }
        await refreshDownloadedModels();
        setStatus(finalStatus);
      } catch (err) {
        console.error(err);
        setStatus(`Failed to delete ${modelId}. See console for details.`);
        deleteButton.disabled = false;
      }
    });

    if (activeModelId === modelId) {
      const active = document.createElement("span");
      active.className = "status-text";
      active.textContent = "Active";
      actions.appendChild(active);
    }

    actions.appendChild(deleteButton);
    item.appendChild(name);
    item.appendChild(actions);
    listEl.appendChild(item);
  });
}

async function initializeWebLLMEngine() {
  setStatus("Starting model download / load...");
  selectedModel = document.getElementById("model-selection").value;

  await model.download_model(selectedModel, (progressMsg) => {
    console.log("initialize:", progressMsg);
    setStatus(progressMsg);
  });

  activeModelId = selectedModel;
  await refreshDownloadedModels();
}

async function onMessageSend() {
  const input = document.getElementById("user-input").value.trim();
  if (input.length === 0) {
    return;
  }
  document.getElementById("send").disabled = true;

  appendMessage({ content: input, role: "user" });

  document.getElementById("user-input").value = "";
  document.getElementById("user-input").setAttribute("placeholder", "Generating...");

  appendMessage({ content: "typing...", role: "assistant" });

  try {
    let curMessage = "";
    const generator = model.chat_stream(input);
    for await (const textChunk of generator) {
      curMessage += textChunk;
      updateLastMessage(curMessage);
    }
  } catch (err) {
    console.error(err);
    updateLastMessage("Error generating response.");
  }

  document.getElementById("send").disabled = false;
  document.getElementById("user-input").setAttribute("placeholder", "Type your message...");
}

function appendMessage(message) {
  const chatBox = document.getElementById("chat-box");
  const container = document.createElement("div");
  container.classList.add("message-container");
  const newMessage = document.createElement("div");
  newMessage.classList.add("message");
  newMessage.textContent = message.content;

  if (message.role === "user") {
    container.classList.add("user");
  } else {
    container.classList.add("assistant");
  }

  container.appendChild(newMessage);
  chatBox.appendChild(container);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function updateLastMessage(content) {
  const messageDoms = document.getElementById("chat-box").querySelectorAll(".message");
  const lastMessageDom = messageDoms[messageDoms.length - 1];
  lastMessageDom.textContent = content;
}

/*************** UI binding ***************/
availableModels.forEach((modelId) => {
  const option = document.createElement("option");
  option.value = modelId;
  option.textContent = modelId;
  document.getElementById("model-selection").appendChild(option);
});
document.getElementById("model-selection").value = selectedModel;

document.getElementById("download").addEventListener("click", function () {
  initializeWebLLMEngine().then(() => {
    document.getElementById("send").disabled = false;
    clearStatus();
  });
});

document.getElementById("send").addEventListener("click", function () {
  onMessageSend();
});

document.getElementById("refresh-downloads").addEventListener("click", function () {
  refreshDownloadedModels().catch(console.error);
});

refreshDownloadedModels().catch(console.error);
