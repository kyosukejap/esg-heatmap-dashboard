const CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTrYW2_Bg-WZR7PaiBwMdOuS_zEFec0X9RHyyTT3BW6dHlb7-b_2rlmthWs0dRk-QMHjdbshVhH3o02/pub?gid=1172529401&single=true&output=csv';

let rawData = [];
let validData = [];
let globalStats = [];
let columnMinMax = {};
let brandColumnMinMax = {};

const CONSTRUCTS = ['Score_E', 'Score_S', 'Score_G', 'DT', 'GS', 'PIL', 'BT', 'WTP'];

// Flexible checking for variations in country names
function isEastAsia(c) {
    if(!c) return false;
    const str = String(c).toLowerCase();
    return str.includes('japan') || str.includes('china') || str.includes('korea');
}
function isSoutheastAsia(c) {
    if(!c) return false;
    const str = String(c).toLowerCase();
    return str.includes('malaysia') || str.includes('vietnam') || str.includes('indonesia') || str.includes('thailand') || str.includes('philippines');
}

// Categories for Master Table (excluding brands)
const CATEGORIES = [
    { id: 'Overall', label: 'Overall', type: 'overall' },
    { id: 'Region', label: 'By Region', type: 'region' },
    { id: 'Country', label: 'By Country & Malaysia Sub-groups', type: 'country' },
    { id: 'Overseas', label: 'By Overseas Experience (Q3)', type: 'normal', col: 'Q3_Overseas' },
    { id: 'Professional', label: 'By Professional Background (D8)', type: 'normal', col: 'D8_Professional' },
    { id: 'Gender', label: 'By Gender', type: 'normal', col: 'Gender' },
    { id: 'Age', label: 'By Age', type: 'normal', col: 'Age' },
    { id: 'Income', label: 'By Income', type: 'normal', col: 'Income' },
    { id: 'Religion', label: 'By Religion', type: 'normal', col: 'Religion' }
];

// Likert scale文字列を数値に変換
function likertToNumber(val) {
    if (typeof val === 'number') return val;
    if (typeof val === 'string') {
        const lower = val.toLowerCase();
        if (lower.includes('strongly agree') || lower.includes('very much')) return 5;
        if (lower.includes('agree')) return 4;
        if (lower.includes('neutral') || lower.includes('neither')) return 3;
        if (lower.includes('disagree')) return 2;
        if (lower.includes('strongly disagree') || lower.includes('not at all')) return 1;
        return parseFloat(val) || 0;
    }
    return 0;
}

// スコア計算（複数質問の平均）
function calculateScore(row, questionKeys) {
    const values = questionKeys.map(key => likertToNumber(row[key])).filter(v => v > 0);
    if (values.length === 0) return 0;
    return (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2);
}

async function init() {
    Papa.parse(CSV_URL, {
        download: true,
        header: true,
        dynamicTyping: true,
        complete: function(results) {
            rawData = results.data;
            processData();
            calculateAllStats();
            renderMasterTable();
            setupBrandTabs();
        },
        error: function(err) { console.error("CSV Error:", err); }
    });
}

function processData() {
    // 1. タイムスタンプがある行のみ抽出
    rawData = rawData.filter(row => row['タイムスタンプ']);

    // 2. Dynamic Key Mapping for long Google Forms questions
    const keys = Object.keys(rawData[0]);
    const q3Key = keys.find(k => k.toLowerCase().includes('lived outside') || k.toLowerCase().includes('abroad')) || 'Q3_Overseas';
    // FIX: Using more specific keywords to prevent matching GS1 ("marketing purposes")
    const d8Key = keys.find(k => k.toLowerCase().includes('immediate family') || k.toLowerCase().includes('departments')) || 'D8_Professional';
    const q4Key = keys.find(k => k.toLowerCase().includes('one brand')) || 'Brand';
    const q6Key = keys.find(k => k.toLowerCase().includes('q6') || k.toLowerCase().includes('screening')) || 'Q6_Screening';

    // 3. 各行のデータを前処理
    rawData = rawData.map(row => {
        const country = row['Q2. Which country/region do you primarily identify with? (e.g., your nationality or cultural background)'] || 
                       row['Q2b. If you selected "Other" above, please specify your country or region:'] || 'Unknown';
        
        return {
            Country: row['Q2. Which country/region do you primarily identify with? (e.g., your nationality or cultural background)'] || 
                    row['Q2b. If you selected "Other" above, please specify your country or region:'] || 'Unknown',
            Q6_Screening: row[q6Key] || 'Unknown',
            Score_E: calculateScore(row, [
                'E1. This brand makes a strong effort to reduce its environmental impact (e.g., reducing carbon emissions, minimizing waste).',
                'E2. This brand uses eco-friendly materials and sustainable production methods.',
                'E3. This brand actively participates in environmental protection initiatives.'
            ]),
            Score_S: calculateScore(row, [
                'S1. This brand actively contributes to the well-being of the local community.',
                'S2. This brand is known for treating its employees and supply-chain workers fairly.',
                'S3. This brand demonstrates a strong commitment to social responsibility and the fair treatment of everyone involved in its business.'
            ]),
            Score_G: calculateScore(row, [
                'G1. This brand operates with high ethical standards and transparency.',
                'G2. This brand responsibly manages customer data and protects user privacy.',
                'G3. This brand is managed in a fair, honest, and accountable manner.'
            ]),
            PIL: calculateScore(row, [
                'PIL1. This brand\'s activities align well with the social norms and cultural values of my country.',
                'PIL2. This brand meets the regulatory and ethical expectations of my society.',
                'PIL3. In my country, this brand\'s business practices are widely considered appropriate and right.'
            ]),
            BT: calculateScore(row, [
                'BT1. I trust this brand to meet my expectations.',
                'BT2. I have full confidence in this brand.',
                'BT3. This brand is honest and sincere in addressing customer needs.',
                'BT4. This brand never disappoints me.'
            ]),
            WTP: calculateScore(row, [
                'WTP1. I am willing to pay a higher price for this brand compared to other similar brands.',
                'WTP2. I would continue to buy this brand even if its prices increase slightly.',
                'WTP3. It is acceptable to pay more for this brand because of its overall value and reliability.'
            ]),
            DT: calculateScore(row, [
                'DT1. This brand effectively uses digital platforms (e.g., apps, websites, social media) to communicate its sustainability efforts.',
                'DT2. Through this brand\'s apps, website, or social media, I can easily see what it is actually doing for the environment and society.',
                'DT3. This brand\'s digital presence makes it easy for consumers to engage with their ethical practices.'
            ]),
            GS: calculateScore(row, [
                'GS1. I believe most corporate environmental claims are just for marketing purposes.',
                'GS2. I often doubt the truthfulness of companies\' sustainability campaigns.',
                'GS3. I feel that many brands exaggerate their environmental and social contributions (i.e., greenwashing).'
            ]),
            // Map dynamic keys to standard keys
            Q3_Overseas: row[q3Key] ? String(row[q3Key]) : 'No Data',
            D8_Professional: row[d8Key] ? String(row[d8Key]) : 'No Data',
            Brand: row[q4Key] ? String(row[q4Key]).trim() : 'Unknown',
            Gender: row['D1. What is your gender?'] || 'Unknown',
            Age: row['Q1. What is your age?'] || 'Unknown',
            Income: row['D4. What is your approximate monthly income (USD equivalent)? (If you are single/student, please indicate your personal income. If you share finances with a spouse or family, please indicate your total household income.)'] || 'Unknown',
            Religion: row['D2. What is your religion?'] || 'Unknown'
        };
    });

    // 4. Q6_Screening == 'Yes' のみ抽出
    validData = rawData.filter(row => {
        if (!row.Country || row.Country === 'Unknown') return false;
        const q6 = String(row.Q6_Screening).toLowerCase();
        return q6 === 'yes' || q6 === 'true' || q6 === '1';
    });

    // 5. Regionラベル付与
    validData.forEach(row => {
        const country = row.Country;
        if (isEastAsia(country)) {
            row.CustomRegion = 'East Asia';
        } else if (isSoutheastAsia(country)) {
            row.CustomRegion = 'Southeast Asia';
        } else {
            row.CustomRegion = 'Others';
        }
    });
}

function calcAverages(dataArray, rowName, isSectionHeader = false) {
    const stats = { name: rowName, N: dataArray.length, isSectionHeader: isSectionHeader };
    if(isSectionHeader) return stats;

    CONSTRUCTS.forEach(key => {
        if (stats.N === 0) { stats[key] = 0; return; }
        const sum = dataArray.reduce((acc, curr) => acc + (Number(curr[key]) || 0), 0);
        stats[key] = parseFloat((sum / stats.N).toFixed(3));
    });
    return stats;
}

function calculateAllStats() {
    globalStats = [];
    
    CATEGORIES.forEach(category => {
        globalStats.push(calcAverages([], `--- ${category.label} ---`, true));
        
        if (category.type === 'overall') {
            globalStats.push(calcAverages(validData, 'Overall Average'));
        } 
        else if (category.type === 'region') {
            const regions = ['East Asia', 'Southeast Asia', 'Others'];
            regions.forEach(reg => {
                const subset = validData.filter(d => d.CustomRegion === reg);
                if(subset.length > 0) globalStats.push(calcAverages(subset, reg));
            });
        }
        else if (category.type === 'country') {
            // Group specific countries visually
            const uniqueCountries = [...new Set(validData.map(item => item.Country))].filter(Boolean);
            
            uniqueCountries.forEach(country => {
                const subset = validData.filter(d => d.Country === country);
                globalStats.push(calcAverages(subset, country));
                
                // Nest Religion for Malaysia
                if (country.toLowerCase().includes('malaysia')) {
                    const myIslam = subset.filter(d => String(d.Religion).toLowerCase().includes('islam'));
                    const myBuddhism = subset.filter(d => String(d.Religion).toLowerCase().includes('buddhism'));
                    if(myIslam.length > 0) globalStats.push(calcAverages(myIslam, '└ Islam', false, true));
                    if(myBuddhism.length > 0) globalStats.push(calcAverages(myBuddhism, '└ Buddhism', false, true));
                }
            });
        }
        else if (category.type === 'normal') {
            const uniqueValues = [...new Set(validData.map(item => item[category.col]))].filter(Boolean).sort();
            uniqueValues.forEach(val => {
                const subset = validData.filter(d => d[category.col] === val);
                globalStats.push(calcAverages(subset, val));
            });
        }
    });

    // Min/Max for Master Table coloring
    CONSTRUCTS.forEach(key => {
        const values = globalStats.filter(row => !row.isSectionHeader && row.N >= 3).map(row => row[key]);
        columnMinMax[key] = {
            min: values.length ? Math.min(...values) : 0,
            max: values.length ? Math.max(...values) : 0
        };
    });
}

function getHeatmapStyle(value, min, max) {
    if (value === 0 || min === max) return 'background-color: #f9fafb; color: #374151;'; // gray-50
    const intensity = (value - min) / (max - min);
    // Base rgb for red: 220, 38, 38
    const opacity = 0.15 + (intensity * 0.85); 
    const textColor = opacity > 0.55 ? '#ffffff' : '#7f1d1d'; // white or very dark red
    return `background-color: rgba(220, 38, 38, ${opacity}); color: ${textColor}; font-weight: ${opacity > 0.55 ? '600' : '500'};`;
}

function renderMasterTable() {
    const tbody = document.getElementById('master-table-body');
    tbody.innerHTML = '';
    
    globalStats.forEach(row => {
        const tr = document.createElement('tr');
        
        if (row.isSectionHeader) {
            tr.innerHTML = `<td colspan="10" class="section-header px-4 py-2 text-left border border-gray-300 sticky left-0">${row.name}</td>`;
            tbody.appendChild(tr);
            return;
        }

        tr.className = "border-b border-gray-300 hover:bg-gray-100";
        const indentClass = row.isIndented ? "pl-8 text-sm text-gray-500" : "px-4 font-semibold text-gray-900";
        
        let html = `<td class="py-3 text-left bg-white border-r border-l border-gray-300 ${indentClass}">${row.name}</td>`;
        html += `<td class="px-4 py-3 border-r border-gray-300 bg-gray-50">${row.N}</td>`;
        
        CONSTRUCTS.forEach(key => {
            const val = row[key];
            const style = row.N >= 3 ? getHeatmapStyle(val, columnMinMax[key].min, columnMinMax[key].max) : 'background-color: #f3f4f6; color: #9ca3af;';
            const displayVal = val > 0 ? val.toFixed(2) : '-';
            html += `<td class="px-3 py-3 border-r border-gray-300" style="${style}">${displayVal}</td>`;
        });
        
        tr.innerHTML = html;
        tbody.appendChild(tr);
    });
}

// ---------------------------
// BRAND TABS LOGIC
// ---------------------------
function setupBrandTabs() {
    const container = document.getElementById('brand-tabs-container');
    const uniqueCountries = [...new Set(validData.map(item => item.Country))].filter(Boolean);
    
    // Add "All" button
    const allBtn = document.createElement('button');
    allBtn.className = 'tab-btn active bg-gray-800 text-white border border-gray-800 px-4 py-1 rounded-full text-sm font-medium transition-colors hover:bg-gray-700';
    allBtn.textContent = 'All Countries';
    allBtn.onclick = () => { selectTab(allBtn, 'All'); };
    container.appendChild(allBtn);

    // Add country buttons
    uniqueCountries.forEach(country => {
        const btn = document.createElement('button');
        btn.className = 'tab-btn border border-gray-400 text-gray-700 px-4 py-1 rounded-full text-sm font-medium transition-colors hover:bg-gray-200';
        btn.textContent = country;
        btn.onclick = () => { selectTab(btn, country); };
        container.appendChild(btn);
    });

    // Render initially for 'All'
    renderBrandTable('All');
}

function selectTab(clickedBtn, targetCountry) {
    document.querySelectorAll('.tab-btn').forEach(b => {
        b.classList.remove('active', 'bg-gray-800', 'text-white', 'border-gray-800');
        b.classList.add('border-gray-400', 'text-gray-700');
    });
    clickedBtn.classList.remove('border-gray-400', 'text-gray-700');
    clickedBtn.classList.add('active', 'bg-gray-800', 'text-white', 'border-gray-800');
    renderBrandTable(targetCountry);
}

function renderBrandTable(targetCountry) {
    const tbody = document.getElementById('brand-table-body');
    tbody.innerHTML = '';
    
    // Filter data by country
    let targetData = targetCountry === 'All' ? validData : validData.filter(d => d.Country === targetCountry);
    
    // Get Top 5 Brands
    const brandCounts = {};
    targetData.forEach(d => { if(d.Brand && d.Brand !== 'Unknown') brandCounts[d.Brand] = (brandCounts[d.Brand] || 0) + 1; });
    const top5 = Object.entries(brandCounts).sort((a,b) => b[1] - a[1]).slice(0,5).map(e => e[0]);
    
    let brandStats = top5.map(brand => {
        const subset = targetData.filter(d => d.Brand === brand);
        return calcAverages(subset, brand);
    });

    // Min/Max for just these 5 rows to color correctly
    brandColumnMinMax = {};
    CONSTRUCTS.forEach(key => {
        const values = brandStats.map(row => row[key]);
        brandColumnMinMax[key] = {
            min: values.length ? Math.min(...values) : 0,
            max: values.length ? Math.max(...values) : 0
        };
    });

    brandStats.forEach(row => {
        const tr = document.createElement('tr');
        tr.className = "border-b border-gray-300 hover:bg-gray-100";
        
        let html = `<td class="px-4 py-3 font-semibold text-left text-gray-900 bg-white border-r border-l border-gray-300">${row.name}</td>`;
        html += `<td class="px-4 py-3 border-r border-gray-300 bg-gray-50">${row.N}</td>`;
        
        CONSTRUCTS.forEach(key => {
            const val = row[key];
            const style = getHeatmapStyle(val, brandColumnMinMax[key].min, brandColumnMinMax[key].max);
            const displayVal = val > 0 ? val.toFixed(2) : '-';
            html += `<td class="px-3 py-3 border-r border-gray-300" style="${style}">${displayVal}</td>`;
        });
        
        tr.innerHTML = html;
        tbody.appendChild(tr);
    });
}

init();
