#!/usr/bin/env python3
"""
ESG Serial Mediation Analysis Pipeline
Calculates Mean Scores, SEM Path Coefficients (β), and Cronbach's α
for exhaustive demographic groupings.
"""

import pandas as pd
import numpy as np
import json
from typing import Dict, List, Any
import semopy
from semopy import Model
import pingouin as pg

# Google Sheets CSV URL
CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTrYW2_Bg-WZR7PaiBwMdOuS_zEFec0X9RHyyTT3BW6dHlb7-b_2rlmthWs0dRk-QMHjdbshVhH3o02/pub?gid=1172529401&single=true&output=csv'

# SEM Model Specification (E/S/G -> PIL -> BT -> WTP)
SEM_MODEL = """
    # Measurement Model
    E =~ E1 + E2 + E3
    S =~ S1 + S2 + S3
    G =~ G1 + G2 + G3
    PIL =~ PIL1 + PIL2 + PIL3
    BT =~ BT1 + BT2 + BT3 + BT4
    WTP =~ WTP1 + WTP2 + WTP3
    DT =~ DT1 + DT2 + DT3
    GS =~ GS1 + GS2 + GS3
    
    # Structural Model (Serial Mediation)
    PIL ~ E + S + G
    BT ~ PIL + DT + GS
    WTP ~ BT
"""

# Construct item mappings
CONSTRUCT_ITEMS = {
    'E': ['E1', 'E2', 'E3'],
    'S': ['S1', 'S2', 'S3'],
    'G': ['G1', 'G2', 'G3'],
    'PIL': ['PIL1', 'PIL2', 'PIL3'],
    'BT': ['BT1', 'BT2', 'BT3', 'BT4'],
    'WTP': ['WTP1', 'WTP2', 'WTP3'],
    'DT': ['DT1', 'DT2', 'DT3'],
    'GS': ['GS1', 'GS2', 'GS3']
}

# Full question names for dynamic matching
QUESTION_PATTERNS = {
    'E1': 'E1. This brand makes a strong effort to reduce its environmental impact',
    'E2': 'E2. This brand uses eco-friendly materials',
    'E3': 'E3. This brand actively participates in environmental protection',
    'S1': 'S1. This brand actively contributes to the well-being of the local community',
    'S2': 'S2. This brand is known for treating its employees',
    'S3': 'S3. This brand demonstrates a strong commitment to social responsibility',
    'G1': 'G1. This brand operates with high ethical standards',
    'G2': 'G2. This brand responsibly manages customer data',
    'G3': 'G3. This brand is managed in a fair, honest, and accountable manner',
    'PIL1': 'PIL1. This brand\'s activities align well with the social norms',
    'PIL2': 'PIL2. This brand meets the regulatory and ethical expectations',
    'PIL3': 'PIL3. In my country, this brand\'s business practices are widely considered appropriate',
    'BT1': 'BT1. I trust this brand to meet my expectations',
    'BT2': 'BT2. I have full confidence in this brand',
    'BT3': 'BT3. This brand is honest and sincere',
    'BT4': 'BT4. This brand never disappoints me',
    'WTP1': 'WTP1. I am willing to pay a higher price',
    'WTP2': 'WTP2. I would continue to buy this brand even if its prices increase',
    'WTP3': 'WTP3. It is acceptable to pay more for this brand',
    'DT1': 'DT1. This brand effectively uses digital platforms',
    'DT2': 'DT2. Through this brand\'s apps, website, or social media',
    'DT3': 'DT3. This brand\'s digital presence makes it easy',
    'GS1': 'GS1. I believe most corporate environmental claims are just for marketing purposes',
    'GS2': 'GS2. I often doubt the truthfulness of companies\' sustainability campaigns',
    'GS3': 'GS3. I feel that many brands exaggerate their environmental and social contributions'
}

# MGA Institutional Development Groupings
MGA_GROUPS = {
    'East Asia': ['Japan', 'China', 'Korea', 'South Korea', 'Taiwan', 'Hong Kong', 'HK'],
    'Upper ASEAN': ['Malaysia', 'Thailand', 'Singapore'],
    'Middle ASEAN': ['Vietnam', 'Indonesia'],
    'Lower ASEAN': ['Philippines', 'Myanmar', 'Cambodia', 'Laos']
}

def load_and_preprocess_data() -> pd.DataFrame:
    """Load CSV and preprocess data."""
    print("Loading data from Google Sheets...")
    df = pd.read_csv(CSV_URL)
    
    # Filter for valid responses (Q6_Screening = "Yes")
    q6_col = find_column(df, ['q6', 'screening'])
    if q6_col:
        df = df[df[q6_col].astype(str).str.lower().isin(['yes', 'true', '1'])]
    
    # Filter for timestamp presence
    df = df[df.columns[df.columns.str.contains('タイムスタンプ', case=False, na=False)]]
    
    print(f"Loaded {len(df)} valid responses")
    return df

def find_column(df: pd.DataFrame, patterns: List[str]) -> str:
    """Find column name by pattern matching."""
    for col in df.columns:
        col_lower = str(col).lower()
        if any(pattern.lower() in col_lower for pattern in patterns):
            return col
    return None

def map_columns(df: pd.DataFrame) -> Dict[str, str]:
    """Map Google Forms column names to standard keys."""
    mapping = {}
    
    # Map construct items
    for item_key, pattern in QUESTION_PATTERNS.items():
        col = find_column(df, [pattern])
        if col:
            mapping[item_key] = col
    
    # Map demographic columns
    mapping['Country'] = find_column(df, ['country', 'region', 'Q2'])
    mapping['Q3_Overseas'] = find_column(df, ['lived outside', 'abroad', 'Q3'])
    mapping['D3_Education'] = find_column(df, ['education', 'degree', 'D3'])
    mapping['D4_Income'] = find_column(df, ['income', 'D4'])
    mapping['D1_Gender'] = find_column(df, ['gender', 'D1'])
    mapping['D2_Religion'] = find_column(df, ['religion', 'D2'])
    
    return mapping

def likert_to_numeric(val) -> float:
    """Convert Likert scale strings to numeric values."""
    if pd.isna(val):
        return np.nan
    
    val_str = str(val).lower()
    
    # Common Likert scale mappings
    likert_map = {
        'strongly disagree': 1, 'disagree': 2, 'neutral': 3, 'agree': 4, 'strongly agree': 5,
        '1': 1, '2': 2, '3': 3, '4': 4, '5': 5,
        'strongly disagree ': 1, 'disagree ': 2, 'neutral ': 3, 'agree ': 4, 'strongly agree ': 5
    }
    
    for key, num in likert_map.items():
        if key in val_str:
            return num
    
    # Try direct conversion
    try:
        return float(val)
    except:
        return np.nan

def calculate_construct_scores(df: pd.DataFrame, mapping: Dict[str, str]) -> pd.DataFrame:
    """Calculate construct scores from item responses."""
    df = df.copy()
    
    for construct, items in CONSTRUCT_ITEMS.items():
        item_cols = [mapping.get(item) for item in items if mapping.get(item)]
        if item_cols:
            # Convert to numeric and calculate mean
            item_data = df[item_cols].applymap(likert_to_numeric)
            df[f'Score_{construct}'] = item_data.mean(axis=1, skipna=True)
    
    return df

def calculate_cronbach_alpha(df: pd.DataFrame, mapping: Dict[str, str]) -> Dict[str, float]:
    """Calculate Cronbach's α for each construct."""
    alphas = {}
    
    for construct, items in CONSTRUCT_ITEMS.items():
        item_cols = [mapping.get(item) for item in items if mapping.get(item)]
        if item_cols and len(item_cols) >= 2:
            item_data = df[item_cols].applymap(likert_to_numeric)
            item_data = item_data.dropna()
            
            if len(item_data) > 0:
                try:
                    alpha = pg.cronbach_alpha(item_data)[0]
                    alphas[construct] = round(alpha, 3)
                except:
                    alphas[construct] = np.nan
            else:
                alphas[construct] = np.nan
        else:
            alphas[construct] = np.nan
    
    return alphas

def calculate_sem_paths(df: pd.DataFrame, mapping: Dict[str, str]) -> Dict[str, float]:
    """Calculate SEM path coefficients using semopy."""
    paths = {}
    
    # Prepare data for SEM
    sem_data = pd.DataFrame()
    
    # Map columns to SEM variable names
    for item_key, pattern in QUESTION_PATTERNS.items():
        col = mapping.get(item_key)
        if col:
            sem_data[item_key] = df[col].apply(likert_to_numeric)
    
    # Drop rows with missing values
    sem_data = sem_data.dropna()
    
    if len(sem_data) < 50:  # Minimum sample size for SEM
        return {key: np.nan for key in ['E->PIL', 'S->PIL', 'G->PIL', 'PIL->BT', 'DT->BT', 'GS->BT', 'BT->WTP']}
    
    try:
        model = Model(SEM_MODEL)
        results = model.fit(sem_data)
        estimates = model.inspect()
        
        # Extract path coefficients
        path_map = {
            'E -> PIL': 'E->PIL',
            'S -> PIL': 'S->PIL',
            'G -> PIL': 'G->PIL',
            'PIL -> BT': 'PIL->BT',
            'DT -> BT': 'DT->BT',
            'GS -> BT': 'GS->BT',
            'BT -> WTP': 'BT->WTP'
        }
        
        for sem_path, output_key in path_map.items():
            path_row = estimates[estimates['lval'] == sem_path.split(' -> ')[0]]
            path_row = path_row[path_row['rval'] == sem_path.split(' -> ')[1]]
            if len(path_row) > 0:
                paths[output_key] = round(float(path_row.iloc[0]['Estimate']), 3)
            else:
                paths[output_key] = np.nan
    except Exception as e:
        print(f"SEM calculation failed: {e}")
        paths = {key: np.nan for key in ['E->PIL', 'S->PIL', 'G->PIL', 'PIL->BT', 'DT->BT', 'GS->BT', 'BT->WTP']}
    
    return paths

def calculate_group_stats(df: pd.DataFrame, group_name: str, mapping: Dict[str, str]) -> Dict[str, Any]:
    """Calculate statistics for a specific group."""
    group_df = df.copy()
    
    # Calculate construct means
    construct_means = {}
    for construct in CONSTRUCT_ITEMS.keys():
        score_col = f'Score_{construct}'
        if score_col in group_df.columns:
            construct_means[construct] = round(group_df[score_col].mean(), 3)
    
    # Calculate Cronbach's α
    alphas = calculate_cronbach_alpha(group_df, mapping)
    
    # Calculate SEM paths
    paths = calculate_sem_paths(group_df, mapping)
    
    return {
        'group_name': group_name,
        'N': len(group_df),
        'means': construct_means,
        'alphas': alphas,
        'paths': paths
    }

def get_mga_group(country: str) -> str:
    """Get MGA institutional development group for a country."""
    for group, countries in MGA_GROUPS.items():
        if country and any(c.lower() in str(country).lower() for c in countries):
            return group
    return 'Others'

def generate_exhaustive_groups(df: pd.DataFrame, mapping: Dict[str, str]) -> List[Dict[str, Any]]:
    """Generate exhaustive demographic groupings."""
    results = []
    
    # 1. Overall
    print("Calculating Overall...")
    results.append(calculate_group_stats(df, 'Overall', mapping))
    
    # 2. By Country
    print("Calculating by Country...")
    country_col = mapping.get('Country')
    if country_col:
        countries = df[country_col].dropna().unique()
        for country in countries:
            country_df = df[df[country_col] == country]
            if len(country_df) >= 10:
                results.append(calculate_group_stats(country_df, f'Country: {country}', mapping))
    
    # 3. By MGA Institutional Development
    print("Calculating by MGA Groups...")
    if country_col:
        df['MGA_Group'] = df[country_col].apply(get_mga_group)
        for mga_group in ['East Asia', 'Upper ASEAN', 'Middle ASEAN', 'Lower ASEAN', 'Others']:
            mga_df = df[df['MGA_Group'] == mga_group]
            if len(mga_df) >= 10:
                results.append(calculate_group_stats(mga_df, f'MGA: {mga_group}', mapping))
    
    # 4. By Religion
    print("Calculating by Religion...")
    religion_col = mapping.get('D2_Religion')
    if religion_col:
        religions = df[religion_col].dropna().unique()
        for religion in religions:
            religion_df = df[df[religion_col] == religion]
            if len(religion_df) >= 10:
                results.append(calculate_group_stats(religion_df, f'Religion: {religion}', mapping))
    
    # 5. By Overseas Experience (Q3)
    print("Calculating by Overseas Experience...")
    overseas_col = mapping.get('Q3_Overseas')
    if overseas_col:
        overseas_values = df[overseas_col].dropna().unique()
        for value in overseas_values:
            overseas_df = df[df[overseas_col] == value]
            if len(overseas_df) >= 10:
                results.append(calculate_group_stats(overseas_df, f'Overseas: {value}', mapping))
    
    # 6. By Education Level (D3)
    print("Calculating by Education...")
    education_col = mapping.get('D3_Education')
    if education_col:
        education_levels = df[education_col].dropna().unique()
        for level in education_levels:
            education_df = df[df[education_col] == level]
            if len(education_df) >= 10:
                results.append(calculate_group_stats(education_df, f'Education: {level}', mapping))
    
    # 7. By Income Level (D4)
    print("Calculating by Income...")
    income_col = mapping.get('D4_Income')
    if income_col:
        income_levels = df[income_col].dropna().unique()
        for level in income_levels:
            income_df = df[df[income_col] == level]
            if len(income_df) >= 10:
                results.append(calculate_group_stats(income_df, f'Income: {level}', mapping))
    
    # 8. By Gender (D1)
    print("Calculating by Gender...")
    gender_col = mapping.get('D1_Gender')
    if gender_col:
        genders = df[gender_col].dropna().unique()
        for gender in genders:
            gender_df = df[df[gender_col] == gender]
            if len(gender_df) >= 10:
                results.append(calculate_group_stats(gender_df, f'Gender: {gender}', mapping))
    
    # 9. Malaysia Deep-Dive (Intersectional Groups)
    print("Calculating Malaysia Deep-Dive...")
    if country_col:
        malaysia_df = df[df[country_col].str.contains('Malaysia', case=False, na=False)]
        if len(malaysia_df) >= 10:
            # Malaysia by Religion
            if religion_col:
                for religion in ['Islam', 'Buddhism']:
                    my_religion_df = malaysia_df[malaysia_df[religion_col].str.contains(religion, case=False, na=False)]
                    if len(my_religion_df) >= 5:
                        results.append(calculate_group_stats(my_religion_df, f'Malaysia - {religion}', mapping))
            
            # Malaysia by Income (High/Low)
            if income_col:
                income_values = malaysia_df[income_col].dropna().unique()
                for income in income_values:
                    my_income_df = malaysia_df[malaysia_df[income_col] == income]
                    if len(my_income_df) >= 5:
                        results.append(calculate_group_stats(my_income_df, f'Malaysia - Income: {income}', mapping))
            
            # Malaysia by Gender
            if gender_col:
                for gender in ['Male', 'Female']:
                    my_gender_df = malaysia_df[malaysia_df[gender_col].str.contains(gender, case=False, na=False)]
                    if len(my_gender_df) >= 5:
                        results.append(calculate_group_stats(my_gender_df, f'Malaysia - {gender}', mapping))
    
    return results

def main():
    """Main analysis pipeline."""
    print("=" * 60)
    print("ESG Serial Mediation Analysis Pipeline")
    print("=" * 60)
    
    # Load and preprocess data
    df = load_and_preprocess_data()
    
    # Map columns
    mapping = map_columns(df)
    print(f"\nColumn mapping: {mapping}")
    
    # Calculate construct scores
    df = calculate_construct_scores(df, mapping)
    
    # Generate exhaustive groupings
    results = generate_exhaustive_groups(df, mapping)
    
    # Save results to JSON
    output = {
        'generated_at': pd.Timestamp.now().isoformat(),
        'total_groups': len(results),
        'groups': results
    }
    
    with open('analysis_results.json', 'w') as f:
        json.dump(output, f, indent=2)
    
    print(f"\nAnalysis complete! Results saved to analysis_results.json")
    print(f"Total groups analyzed: {len(results)}")

if __name__ == '__main__':
    main()
