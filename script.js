// Load analysis results from Python pipeline
let analysisResults = null;
let currentMode = 'mean'; // 'mean', 'sem', 'alpha'

const CONSTRUCTS = ['E', 'S', 'G', 'DT', 'GS', 'PIL', 'BT', 'WTP'];

const SEM_PATHS = ['E->PIL', 'S->PIL', 'G->PIL', 'PIL->BT', 'DT->BT', 'GS->BT', 'BT->WTP'];

// Mode-specific configurations
const MODE_CONFIG = {
    mean: {
        title: 'Mean Scores Analysis',
        headerLabels: ['Env (E)', 'Social (S)', 'Gov (G)', 'DT', 'GS', 'PIL', '➔ Brand Trust', '➔ WTP'],
        dataKey: 'means',
        themeClass: 'theme-mean'
    },
    sem: {
        title: 'SEM Path Coefficients (β)',
        headerLabels: ['E→PIL', 'S→PIL', 'G→PIL', 'DT→BT', 'GS→BT', 'PIL→BT', 'BT→WTP', ''],
        dataKey: 'paths',
        themeClass: 'theme-sem'
    },
    alpha: {
        title: 'Cronbach\'s α Reliability',
        headerLabels: ['E α', 'S α', 'G α', 'DT α', 'GS α', 'PIL α', 'BT α', 'WTP α'],
        dataKey: 'alphas',
        themeClass: 'theme-alpha'
    }
};

async function init() {
    // Try to load from analysis_results.json first
    try {
        const response = await fetch('analysis_results.json');
        if (response.ok) {
            analysisResults = await response.json();
            console.log('Loaded analysis results from Python pipeline', analysisResults);
            renderMasterTable();
            return;
        } else {
            console.error('Failed to load analysis_results.json:', response.status, response.statusText);
        }
    } catch (e) {
        console.error('Error loading analysis_results.json:', e);
    }
    
    // Fallback: Show loading message
    document.getElementById('master-table-body').innerHTML = 
        '<tr><td colspan="10" class="px-4 py-8 text-center">Loading analysis results...<br><small>If this persists, run the Python analysis pipeline.</small></td></tr>';
}

function switchMode(mode) {
    currentMode = mode;
    
    // Update button states
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.classList.remove('active');
        btn.style.backgroundColor = 'transparent';
        btn.style.borderColor = 'var(--btn-inactive)';
    });
    
    const activeBtn = document.getElementById(`mode-${mode}`);
    activeBtn.classList.add('active');
    activeBtn.style.backgroundColor = 'var(--btn-active)';
    activeBtn.style.borderColor = 'var(--btn-active)';
    
    // Update theme
    document.body.className = `${MODE_CONFIG[mode].themeClass} font-sans pb-12`;
    document.body.style.backgroundColor = 'var(--bg-color)';
    
    // Update title
    document.getElementById('table-title').textContent = MODE_CONFIG[mode].title;
    
    // Update table headers
    updateTableHeaders(mode);
    
    // Re-render table
    renderMasterTable();
}

function updateTableHeaders(mode) {
    const labels = MODE_CONFIG[mode].headerLabels;
    const headerIds = ['th-e', 'th-s', 'th-g', 'th-dt', 'th-gs', 'th-pil', 'th-bt', 'th-wtp'];
    
    headerIds.forEach((id, index) => {
        const th = document.getElementById(id);
        if (th) th.textContent = labels[index];
    });
}

function getHeatmapStyle(value, mode) {
    if (value === null || value === undefined || isNaN(value)) {
        return 'background-color: #f9fafb; color: #9ca3af;';
    }
    
    if (mode === 'alpha') {
        // Cronbach's α specific coloring
        if (value >= 0.80) {
            // Highly reliable - dark blue
            return 'background-color: #1e3a8a; color: white; font-weight: 600;';
        } else if (value >= 0.70) {
            // Acceptable - light blue
            return 'background-color: #60a5fa; color: white; font-weight: 500;';
        } else if (value >= 0.60) {
            // Questionable - orange
            return 'background-color: #f97316; color: white; font-weight: 500;';
        } else {
            // Poor - red
            return 'background-color: #dc2626; color: white; font-weight: 600;';
        }
    } else if (mode === 'sem') {
        // SEM paths - green heatmap
        const absValue = Math.abs(value);
        const intensity = Math.min(absValue / 0.5, 1); // Normalize assuming max β ≈ 0.5
        const opacity = 0.15 + (intensity * 0.85);
        const textColor = opacity > 0.55 ? '#ffffff' : '#064e3b';
        return `background-color: rgba(5, 150, 105, ${opacity}); color: ${textColor}; font-weight: ${opacity > 0.55 ? '600' : '500'};`;
    } else {
        // Mean scores - red heatmap
        const intensity = (value - 1) / 4; // Normalize 1-5 Likert scale
        const opacity = 0.15 + (intensity * 0.85);
        const textColor = opacity > 0.55 ? '#ffffff' : '#7f1d1d';
        return `background-color: rgba(220, 38, 38, ${opacity}); color: ${textColor}; font-weight: ${opacity > 0.55 ? '600' : '500'};`;
    }
}

function renderMasterTable() {
    const tbody = document.getElementById('master-table-body');
    tbody.innerHTML = '';
    
    if (!analysisResults || !analysisResults.groups) {
        tbody.innerHTML = '<tr><td colspan="10" class="px-4 py-8 text-center">No analysis results available. Please run the Python pipeline.</td></tr>';
        return;
    }
    
    const dataKey = MODE_CONFIG[currentMode].dataKey;
    const groups = analysisResults.groups;
    
    // Calculate min/max for heatmap coloring (except for alpha mode which has fixed thresholds)
    let columnMinMax = {};
    if (currentMode !== 'alpha') {
        CONSTRUCTS.forEach((key, index) => {
            const values = groups.map(g => {
                if (currentMode === 'sem') {
                    return g.paths ? g.paths[SEM_PATHS[index]] : null;
                } else {
                    return g.means ? g.means[key] : null;
                }
            }).filter(v => v !== null && !isNaN(v));
            columnMinMax[key] = {
                min: values.length ? Math.min(...values) : 0,
                max: values.length ? Math.max(...values) : 0
            };
        });
    }
    
    // Group by category
    const grouped = {
        'Overall': [],
        'Country': [],
        'MGA Groups': [],
        'Religion': [],
        'Overseas Experience': [],
        'Education': [],
        'Income': [],
        'Gender': []
    };
    
    const targetCountries = ['Malaysia', 'Indonesia', 'Thailand', 'Philippines', 'Vietnam'];
    
    groups.forEach(group => {
        const name = group.group_name;
        if (name === 'Overall' || name.startsWith('Region:')) {
            grouped['Overall'].push(group);
        } else if (name.startsWith('Country:')) {
            const countryName = name.replace('Country: ', '');
            if (targetCountries.some(c => countryName.includes(c))) {
                grouped['Country'].push(group);
            }
        } else if (name.startsWith('Malaysia -')) {
            // Add Malaysia subgroups to Country section
            grouped['Country'].push(group);
        } else if (name.startsWith('MGA:')) {
            grouped['MGA Groups'].push(group);
        } else if (name.startsWith('Religion:')) {
            grouped['Religion'].push(group);
        } else if (name.startsWith('Overseas:')) {
            grouped['Overseas Experience'].push(group);
        } else if (name.startsWith('Education:')) {
            grouped['Education'].push(group);
        } else if (name.startsWith('Income:')) {
            grouped['Income'].push(group);
        } else if (name.startsWith('Gender:')) {
            grouped['Gender'].push(group);
        }
    });
    
    // Render sections
    Object.entries(grouped).forEach(([sectionName, sectionGroups]) => {
        if (sectionGroups.length === 0) return;
        
        // Section header
        const headerRow = document.createElement('tr');
        headerRow.innerHTML = `<td colspan="10" class="section-header px-4 py-2 text-left border sticky left-0">--- ${sectionName} ---</td>`;
        tbody.appendChild(headerRow);
        
        // Group rows
        sectionGroups.forEach(group => {
            const tr = document.createElement('tr');
            tr.className = "border-b hover:bg-gray-100";
            tr.style.borderColor = 'var(--table-border)';
            
            const displayName = group.group_name.replace(/^(Country: |MGA: |Religion: |Overseas: |Education: |Income: |Gender: )/, '');
            const isIndented = group.group_name.startsWith('Malaysia -');
            const indentClass = isIndented ? "pl-8 text-sm" : "px-4 font-semibold";
            
            let html = `<td class="py-3 text-left bg-white border-r border-l ${indentClass}" style="border-color: var(--table-border); color: var(--section-text);">${displayName}</td>`;
            html += `<td class="px-4 py-3 border-r bg-gray-50" style="border-color: var(--table-border);">${group.N}</td>`;
            
            if (currentMode === 'sem') {
                SEM_PATHS.forEach(path => {
                    const val = group.paths ? group.paths[path] : null;
                    const style = getHeatmapStyle(val, currentMode);
                    const displayVal = val !== null && !isNaN(val) ? val.toFixed(3) : '-';
                    html += `<td class="px-3 py-3 border-r" style="border-color: var(--table-border); ${style}">${displayVal}</td>`;
                });
                // Empty cell for the 8th column (SEM has only 7 paths)
                html += `<td class="px-3 py-3 border-r" style="border-color: var(--table-border); background-color: #f9fafb;"></td>`;
            } else {
                CONSTRUCTS.forEach(key => {
                    const val = group[dataKey] ? group[dataKey][key] : null;
                    const style = getHeatmapStyle(val, currentMode);
                    const displayVal = val !== null && !isNaN(val) ? val.toFixed(3) : '-';
                    html += `<td class="px-3 py-3 border-r" style="border-color: var(--table-border); ${style}">${displayVal}</td>`;
                });
            }
            
            tr.innerHTML = html;
            tbody.appendChild(tr);
        });
    });
}

// Initialize on load
init();
