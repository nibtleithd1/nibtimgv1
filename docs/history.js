export class HistoryManager {
    constructor(app) {
        this.app = app;
    }

    init(app) {
        this.app = app;
    }

    loadHistory() {
        const history = JSON.parse(localStorage.getItem('leitnerHistory') || '[]');
        const historyList = document.getElementById('history-list');
        
        historyList.innerHTML = '';
        
        if (history.length === 0) {
            historyList.innerHTML = '<p class="text-gray-500 text-center p-2">Aucun historique de révision</p>';
            return;
        }

        history.forEach(item => {
            const historyItem = document.createElement('div');
            historyItem.className = 'history-item p-2 border-b border-gray-200';
            
            const resultIcon = item.isCorrect ? '✅' : '❌';
            const time = new Date(item.timestamp).toLocaleTimeString('fr-FR');
            const date = new Date(item.timestamp).toLocaleDateString('fr-FR');
            
            historyItem.innerHTML = `
                <div class="flex justify-between items-start">
                    <span class="text-sm flex-1">${resultIcon} ${item.question}</span>
                    <span class="text-xs text-gray-500 ml-2">${time}</span>
                </div>
                <div class="text-xs text-gray-600 mt-1">
                    Boîte ${item.oldBox} → ${item.newBox} • ${item.csvFile} • ${date}
                </div>
            `;
            
            historyList.appendChild(historyItem);
        });
    }

    clearHistory() {
        if (confirm('Voulez-vous vraiment effacer l\'historique?')) {
            localStorage.removeItem('leitnerHistory');
            this.loadHistory();
            alert('Historique effacé');
        }
    }
}