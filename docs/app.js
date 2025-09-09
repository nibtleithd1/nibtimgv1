import { GitHubManager } from './github.js';
import { UIManager } from './ui.js';
import { CRUDManager } from './crud.js';
import { HistoryManager } from './history.js';

class LeitnerApp {
    constructor() {
        this.github = new GitHubManager();
        this.ui = new UIManager();
        this.crud = new CRUDManager();
        this.historyManager = new HistoryManager(this);
        
        this.flashcards = [];
        this.currentCSV = 'default';
        this.currentCard = null;
        this.currentBoxNumber = 1;
        this.reviewIntervals = [4, 12, 36, 120, 360]; // Intervalles par défaut en heures (1j, 3j, 9j, 27j, 81j)
        
        this.currentQuestionImageFile = null;
        this.currentAnswerImageFile = null;
        this.imageBasePath = '';
        this.csvSavePath = '';

        this.init();
    }
    
    async init() {
        this.loadConfig();
        this.loadIntervals();
        this.loadPaths();
        this.ui.init(this);
        this.crud.init(this);
        this.historyManager.init(this);
        
        await this.loadCSVFromGitHub();
        this.createBoxes();
        this.bindEvents();
    }
    
    loadConfig() {
        const defaultConfig = {
            repoOwner: 'leitexper1',
            repoName: 'leitexp',
            repoPath: 'docs/',
            githubToken: ''
        };
        
        const savedConfig = JSON.parse(localStorage.getItem('leitnerConfig') || '{}');
        const config = {...defaultConfig, ...savedConfig};
        
        document.getElementById('repo-owner').value = config.repoOwner;
        document.getElementById('repo-name').value = config.repoName;
        document.getElementById('repo-path').value = config.repoPath;
        document.getElementById('github-token').value = config.githubToken;
        
        localStorage.setItem('leitnerConfig', JSON.stringify(config));
        this.github.setConfig(config);
    }
    
    loadPaths() {
        const savedPaths = JSON.parse(localStorage.getItem('leitnerPaths') || '{}');
        this.imageBasePath = savedPaths.imageBasePath || '';
        this.csvSavePath = savedPaths.csvSavePath || '';
        
        document.getElementById('image-path').value = this.imageBasePath;
        document.getElementById('csv-path').value = this.csvSavePath;
    }
    
    savePaths() {
        const paths = {
            imageBasePath: this.imageBasePath,
            csvSavePath: this.csvSavePath
        };
        localStorage.setItem('leitnerPaths', JSON.stringify(paths));
    }
    
    loadIntervals() {
        const savedIntervals = JSON.parse(localStorage.getItem('leitnerIntervals'));
        
        if (savedIntervals && savedIntervals.length === 5) {
            this.reviewIntervals = this.convertIntervalsToHours(savedIntervals);
        }
        
        const intervals = this.convertHoursToIntervals(this.reviewIntervals);
        
        for (let i = 1; i <= 5; i++) {
            document.getElementById(`interval-${i}-value`).value = intervals[i-1].value;
            document.getElementById(`interval-${i}-unit`).value = intervals[i-1].unit;
        }
    }
    
    convertIntervalsToHours(intervals) {
        return intervals.map(interval => {
            const value = parseInt(interval.value);
            const unit = interval.unit;
            return unit === 'days' ? value * 24 : value;
        });
    }
    
    convertHoursToIntervals(hoursArray) {
        return hoursArray.map(hours => {
            if (hours >= 24) {
                return { value: hours / 24, unit: 'days' };
            } else {
                return { value: hours, unit: 'hours' };
            }
        });
    }
    
    saveIntervals() {
        const newIntervals = [];
        
        for (let i = 1; i <= 5; i++) {
            const value = parseInt(document.getElementById(`interval-${i}-value`).value) || 1;
            const unit = document.getElementById(`interval-${i}-unit`).value;
            newIntervals.push({ value, unit });
        }
        
        this.reviewIntervals = this.convertIntervalsToHours(newIntervals);
        localStorage.setItem('leitnerIntervals', JSON.stringify(newIntervals));
        this.updateBoxes();
        alert('Intervalles sauvegardés avec succès!');
    }
    
    async loadCSVFromGitHub() {
        try {
            await this.github.loadCSVList();
            this.ui.populateCSVSelector(this.github.csvFiles);
            
            if (this.github.csvFiles.length > 0) {
                const firstCSV = this.github.csvFiles[0];
                await this.loadCSVFromURL(firstCSV.download_url, firstCSV.name);
            }
        } catch (error) {
            console.error('Erreur de chargement depuis GitHub:', error);
        }
    }
    
    async loadCSVFromURL(url, csvName) {
        try {
            this.flashcards = [];
            this.currentCSV = csvName;
            
            const csvContent = await this.github.loadCSVContent(url);
            this.parseAndLoadCSV(csvContent, csvName);
        } catch (error) {
            console.error('Erreur de chargement du CSV:', error);
            alert('Erreur de chargement: ' + error.message);
        }
    }
    
    parseAndLoadCSV(csvContent, csvName) {
        const importedCards = this.github.parseCSV(csvContent);
        
        if (importedCards.length > 0) {
            importedCards.forEach(card => {
                if (card.questionImage) {
                    card.questionImage = this.github.getImageUrl(card.questionImage, 'question');
                }
                if (card.answerImage) {
                    card.answerImage = this.github.getImageUrl(card.answerImage, 'answer');
                }
            });
            
            this.flashcards = importedCards;
            this.currentCSV = csvName;
            this.saveFlashcards();
            this.updateBoxes();
            
            alert(`${importedCards.length} cartes chargées depuis ${csvName}`);
        } else {
            alert('Aucune carte valide trouvée dans le fichier CSV');
        }
    }
    
    createBoxes() {
        const boxesContainer = document.querySelector('.grid.grid-cols-1.sm\\:grid-cols-2.md\\:grid-cols-3.lg\\:grid-cols-5.gap-4.mb-6');
        boxesContainer.innerHTML = '';
        
        for (let i = 1; i <= 5; i++) {
            const box = document.createElement('div');
            box.className = `box box-border-${i} bg-white rounded-lg shadow-md p-4 text-center cursor-pointer hover:-translate-y-1 transition-transform`;
            box.dataset.boxNumber = i;
            
            const colorClass = `text-box${i}`;
            
            box.innerHTML = `
                <h2 class="text-xl font-bold mb-2 ${colorClass}">Boîte ${i}</h2>
                <div class="box-counter text-sm text-gray-600">0 carte(s)</div>
                <div class="box-next-review text-xs text-gray-400 mt-1"></div>
            `;
            
            box.addEventListener('click', () => {
                this.ui.showCardsList(i, this.flashcards, this.reviewIntervals);
            });
            
            boxesContainer.appendChild(box);
        }
        
        this.updateBoxes();
    }
    
    updateBoxes() {
        for (let i = 1; i <= 5; i++) {
            const boxCards = this.flashcards.filter(card => card.box === i);
            const boxElement = document.querySelector(`.box[data-box-number="${i}"]`);
            
            if (boxElement) {
                const counter = boxElement.querySelector('.box-counter');
                const nextReview = boxElement.querySelector('.box-next-review');
                
                counter.textContent = `${boxCards.length} carte(s)`;
                
                if (boxCards.length > 0) {
                    const nextReviewTime = this.getNextReviewTime(i);
                    nextReview.textContent = `Prochaine rev.: ${this.formatTime(nextReviewTime)}`;
                } else {
                    nextReview.textContent = '';
                }
            }
        }
    }
    
    getNextReviewTime(boxNumber) {
        const boxCards = this.flashcards.filter(card => card.box === boxNumber);
        if (boxCards.length === 0) return null;
        
        return boxCards.reduce((min, card) => {
            const cardNextReview = card.lastReview + this.reviewIntervals[card.box - 1] * 3600 * 1000;
            return Math.min(min, cardNextReview);
        }, Infinity);
    }
    
    formatTime(timestamp) {
        if (!timestamp) return '';
        
        const now = Date.now();
        const date = new Date(timestamp);
        
        if (timestamp <= now) {
            return 'Maintenant';
        }
        
        const today = new Date();
        if (date.getDate() === today.getDate() && 
            date.getMonth() === today.getMonth() && 
            date.getFullYear() === today.getFullYear()) {
            return date.toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'});
        }
        
        return date.toLocaleString('fr-FR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute:'2-digit'
        });
    }
    
    saveFlashcards() {
        if (this.currentCSV && this.currentCSV !== 'default') {
            localStorage.setItem(`leitnerFlashcards_${this.currentCSV}`, JSON.stringify(this.flashcards));
            this.updateBoxes();
        }
    }
    
    processAnswer(isCorrect) {
        if (!this.currentCard) return;
        
        const oldBox = this.currentCard.box;
        this.currentCard.lastReview = Date.now();
        this.currentCard.box = isCorrect ? Math.min(this.currentCard.box + 1, 5) : 1;
        
        this.addToHistory(this.currentCard, oldBox, isCorrect);
        
        const index = this.flashcards.findIndex(c => c.id === this.currentCard.id);
        if (index !== -1) {
            this.flashcards[index] = this.currentCard;
        }
        
        this.saveFlashcards();
        this.ui.hideCardViewer();
        
        if (!document.getElementById('cards-list-container').classList.contains('hidden')) {
            this.ui.showCardsList(this.currentBoxNumber, this.flashcards, this.reviewIntervals);
        }
    }
    
    addToHistory(card, oldBox, isCorrect) {
        const history = JSON.parse(localStorage.getItem('leitnerHistory') || '[]');
        
        history.unshift({
            cardId: card.id,
            question: card.question.substring(0, 50) + (card.question.length > 50 ? '...' : ''),
            oldBox,
            newBox: card.box,
            isCorrect,
            timestamp: Date.now(),
            csvFile: this.currentCSV
        });
        
        if (history.length > 100) {
            history.pop();
        }
        
        localStorage.setItem('leitnerHistory', JSON.stringify(history));
        this.historyManager.loadHistory();
    }
    
    resetAllData() {
        if (confirm('Êtes-vous sûr de vouloir réinitialiser toutes les données? Cette action est irréversible.')) {
            localStorage.clear();
            this.flashcards = [];
            this.currentCSV = 'default';
            this.reviewIntervals = [4, 12, 36, 120, 360];
            this.imageBasePath = '';
            this.csvSavePath = '';
            this.loadConfig();
            this.loadIntervals();
            this.loadPaths();
            this.updateBoxes();
            
            alert('Toutes les données ont été réinitialisées.');
        }
    }
    
    exportAllData() {
        const allData = {};
        
        allData.config = JSON.parse(localStorage.getItem('leitnerConfig') || '{}');
        allData.intervals = JSON.parse(localStorage.getItem('leitnerIntervals') || '[1,3,9,27,81]');
        allData.csvList = JSON.parse(localStorage.getItem('leitnerCSVList') || '[]');
        allData.history = JSON.parse(localStorage.getItem('leitnerHistory') || '[]');
        allData.paths = JSON.parse(localStorage.getItem('leitnerPaths') || '{}');
        
        allData.flashcards = {};
        allData.csvList.forEach(csv => {
            const saved = localStorage.getItem(`leitnerFlashcards_${csv}`);
            if (saved) {
                allData.flashcards[csv] = JSON.parse(saved);
            }
        });
        
        const blob = new Blob([JSON.stringify(allData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `leitner-backup-${new Date().toISOString().split('T')[0]}.json`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
    
    bindEvents() {
        document.getElementById('admin-button').addEventListener('click', () => {
            document.getElementById('admin-panel').classList.remove('hidden');
            this.historyManager.loadHistory();
        });
        
        document.getElementById('close-admin').addEventListener('click', () => {
            document.getElementById('admin-panel').classList.add('hidden');
        });
        
        document.getElementById('save-intervals').addEventListener('click', () => {
            this.saveIntervals();
        });
        
        document.getElementById('reset-all').addEventListener('click', () => {
            this.resetAllData();
        });
        
        document.getElementById('export-all').addEventListener('click', () => {
            this.exportAllData();
        });
        
        document.getElementById('load-github-csv').addEventListener('click', () => {
            this.loadCSVFromGitHub();
        });
        
        document.getElementById('set-image-path').addEventListener('click', () => {
            this.imageBasePath = document.getElementById('image-path').value;
            this.savePaths();
            alert('Chemin des images sauvegardé');
        });
        
        document.getElementById('set-csv-path').addEventListener('click', () => {
            this.csvSavePath = document.getElementById('csv-path').value;
            this.savePaths();
            alert('Chemin des CSV sauvegardé');
        });
        
        document.getElementById('clear-history').addEventListener('click', () => {
            this.historyManager.clearHistory();
        });
    }
}

// Démarrer l'application
document.addEventListener('DOMContentLoaded', () => {
    window.leitnerApp = new LeitnerApp();
});