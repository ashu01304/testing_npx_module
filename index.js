import { WebLLM } from "web-llm-runner";

const llm = new WebLLM();
let activeModel = null;

// Build Model Select
const modelSelect = document.getElementById('model-select');
llm.models_available.forEach(m => {
    const opt = document.createElement('option');
    opt.value = m;
    opt.textContent = m;
    modelSelect.appendChild(opt);
});

async function refreshDownloadedModels() {
    const list = document.getElementById('downloaded-list');
    list.innerHTML = "<i>Checking local caches...</i>";
    
    // Concurrently check all models
    const cachePromises = llm.models_available.map(async (m) => {
        const cached = await llm.local_model_available(m);
        return { id: m, cached };
    });
    const results = await Promise.all(cachePromises);
    const cachedModels = results.filter(r => r.cached);
    
    list.innerHTML = "";
    if (cachedModels.length === 0) {
        list.innerHTML = "<p>No downloaded models.</p>";
        return;
    }
    
    cachedModels.forEach(r => {
        const row = document.createElement('div');
        row.className = "model-row";
        const label = r.id === activeModel ? "<span class='active-label'>Active</span>" : "";
        row.innerHTML = `
            <div class="model-row-left">${r.id}</div>
            <div class="model-row-right">
                ${label}
                <button class="primary-btn" id="delete-${r.id}">Delete</button>
            </div>
        `;
        list.appendChild(row);

        document.getElementById(`delete-${r.id}`).addEventListener('click', async () => {
            const btn = document.getElementById(`delete-${r.id}`);
            btn.innerText = "Deleting...";
            await llm.delete_model(r.id);
            if (activeModel === r.id) activeModel = null;
            refreshDownloadedModels();
        });
    });
}
document.getElementById('refresh-btn').addEventListener('click', refreshDownloadedModels);
refreshDownloadedModels(); // Auto-refresh on mount

// Trigger model download
document.getElementById('download-btn').addEventListener('click', async () => {
    const modelId = modelSelect.value;
    const progressText = document.getElementById('progress-text');
    const btn = document.getElementById('download-btn');
    btn.disabled = true;
    
    try {
        await llm.download_model(modelId, (progress) => {
            progressText.innerText = progress;
        });
        progressText.innerText = "Model Downloaded and Ready!";
        activeModel = modelId;
        refreshDownloadedModels();
    } catch (e) {
        progressText.innerText = "Error: " + e.message;
    }
    btn.disabled = false;
});

// Chat Bubbles Util
function addUserMessage(boardId, text) {
    const board = document.getElementById(boardId);
    const bubble = document.createElement('div');
    bubble.className = 'bubble bubble-user';
    bubble.textContent = text;
    board.appendChild(bubble);
    board.scrollTop = board.scrollHeight;
}

function addAssistantBubble(boardId) {
    const board = document.getElementById(boardId);
    const bubble = document.createElement('div');
    bubble.className = 'bubble bubble-assistant';
    board.appendChild(bubble);
    board.scrollTop = board.scrollHeight;
    return bubble;
}

// Global Reset
document.getElementById('reset-btn').addEventListener('click', () => {
    llm.reset_chat();
    document.getElementById('board-chat-stream').innerHTML = "";
    document.getElementById('board-chat-no-stream').innerHTML = "";
});

// Wire up the 4 Chat APIs
const apis = ['chat-stream', 'chat-no-stream', 'generate-stream', 'generate-no-stream'];

apis.forEach(api => {
    const btn = document.getElementById(`btn-${api}`);
    const input = document.getElementById(`input-${api}`);
    const boardId = `board-${api}`;
    
    btn.addEventListener('click', async () => {
        const text = input.value;
        if (!text) return;
        
        addUserMessage(boardId, text);
        input.value = "";
        btn.disabled = true;
        
        const bubble = addAssistantBubble(boardId);
        
        try {
            if (api === 'chat-stream') {
                const gen = llm.chat_stream(text);
                for await (const chunk of gen) bubble.textContent += chunk;
            } else if (api === 'chat-no-stream') {
                bubble.textContent = "⚙️ Executing...";
                bubble.textContent = await llm.chat_no_stream(text);
            } else if (api === 'generate-stream') {
                const gen = llm.generate_stream(text);
                for await (const chunk of gen) bubble.textContent += chunk;
            } else if (api === 'generate-no-stream') {
                bubble.textContent = "⚙️ Executing...";
                bubble.textContent = await llm.generate_no_stream(text);
            }
        } catch (e) {
            bubble.textContent = "Error: " + e.message;
        }
        
        btn.disabled = false;
        const b = document.getElementById(boardId);
        b.scrollTop = b.scrollHeight;
    });

    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') btn.click();
    });
});
