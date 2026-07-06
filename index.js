// ─── DOM 요소 ───────────────────────────────────────────────────────────────
const form            = document.getElementById('calc-form');
const inputPriceCurr  = document.getElementById('input-price-curr');
const inputPriceOther = document.getElementById('input-price-other');
const inputMpRate     = null;                                        // 제거됨 - 259 MP/억 고정
const inputRateMpPrev = document.getElementById('input-rate-mp-prev'); // 전날 메소마켓 시세
const inputExtraMp    = document.getElementById('input-extra-mp');   // 수동 덮어쓰기 MP
const inputRateMp     = document.getElementById('input-rate-mp');    // 현재 월드 메소마켓 시세
const inputRateCash   = document.getElementById('input-rate-cash');  // 현금 메소 시세
const inputFeeCash    = document.getElementById('input-fee-cash');   // 현금 구매 수수료율
const inputFeeMp      = document.getElementById('input-fee-mp');     // 메소마켓 수수료율

const readoutPriceCurr  = document.getElementById('korean-price-curr');
const readoutPriceOther = document.getElementById('korean-price-other');
const autoMpValue       = document.getElementById('auto-mp-value');

const resultPlaceholder    = document.getElementById('result-placeholder');
const resultContent        = document.getElementById('result-content');
const btnReset             = document.getElementById('btn-reset');

// 결과 표시 요소
const recommendTitle    = document.getElementById('recommend-title');
const recommendDesc     = document.getElementById('recommend-desc');
const recommendCard     = document.getElementById('recommendation-card');
const savingsValue      = document.getElementById('savings-value');

const routeAMesoReal    = document.getElementById('route-a-meso-real');
const routeAMesoNominal = document.getElementById('route-a-meso-nominal');
const routeACash        = document.getElementById('route-a-cash');

const routeBMesoItem    = document.getElementById('route-b-meso-item');
const routeBMp          = document.getElementById('route-b-mp');
const routeBMesoToMp    = document.getElementById('route-b-meso-to-mp');
const routeBMesoReal    = document.getElementById('route-b-meso-real');
const routeBMesoNominal = document.getElementById('route-b-meso-nominal');
const routeBCash        = document.getElementById('route-b-cash');

const noteFeeCash = document.getElementById('note-fee-cash');
const noteFeeMp   = document.getElementById('note-fee-mp');

// ─── 숫자 파서 (한글 지원) ───────────────────────────────────────────────────
function parseKoreanNumber(str) {
    if (!str) return 0;
    let clean = str.replace(/[\s,메소MP]/g, '');
    // 순수 숫자면 그대로 반환
    if (/^\d+(\.\d+)?$/.test(clean)) return parseFloat(clean);

    let total = 0;
    const matchEok = clean.match(/(\d+(?:\.\d+)?)억/);
    if (matchEok) total += parseFloat(matchEok[1]) * 1e8;

    const matchMan = clean.match(/(\d+(?:\.\d+)?)만/);
    if (matchMan) total += parseFloat(matchMan[1]) * 1e4;

    // '억' 뒤 숫자만 있는 경우 (예: 1억5000 → 5000만)
    if (matchEok && !matchMan) {
        const parts = clean.split('억');
        if (parts[1] && /^\d+$/.test(parts[1])) {
            const rest = parseInt(parts[1]);
            total += rest < 10000 ? rest * 1e4 : rest;
        }
    }

    if (!matchEok && !matchMan) {
        const numOnly = parseFloat(clean.replace(/[^0-9.]/g, ''));
        return isNaN(numOnly) ? 0 : numOnly;
    }
    return total;
}

// ─── 포맷터 ──────────────────────────────────────────────────────────────────
function toKoreanMeso(val) {
    if (!val || val <= 0 || isNaN(val)) return '0 메소';
    const eok = Math.floor(val / 1e8);
    const man = Math.floor((val % 1e8) / 1e4);
    const parts = [];
    if (eok > 0) parts.push(`${eok.toLocaleString()}억`);
    if (man > 0) parts.push(`${man.toLocaleString()}만`);
    return (parts.join(' ') || '0') + ' 메소';
}

function toWon(val) {
    return Math.round(val).toLocaleString() + ' 원';
}

function toMP(val) {
    return Math.round(val).toLocaleString() + ' MP';
}

// 고정 공식: Math.floor(메소가격 / 1억 × 259)
const MP_RATE_PER_EOK = 259;

function calcAutoMp(mesoPrice, rate) {
    if (mesoPrice <= 0 || !rate) return 0;
    // 아이템 가격의 10% 수수료에 해당하는 메포
    const feeMeso = mesoPrice * 0.1;
    return Math.floor(feeMeso / 1e8 * rate);
}

// 우선순위: 수동 입력 > 자동 역산
function getNeededMp(rate) {
    const manual = parseKoreanNumber(inputExtraMp.value);
    if (manual > 0) return manual;
    return calcAutoMp(parseKoreanNumber(inputPriceOther.value), rate);
}

function refreshAutoMpReadout(rate) {
    const priceOther = parseKoreanNumber(inputPriceOther.value);
    const manualVal  = parseKoreanNumber(inputExtraMp.value);

    if (manualVal > 0) {
        autoMpValue.textContent = manualVal.toLocaleString() + ' MP (수동 입력)';
        autoMpValue.style.color = 'var(--accent-orange)';
    } else if (priceOther > 0 && rate > 0) {
        const auto = calcAutoMp(priceOther, rate);
        autoMpValue.textContent = auto.toLocaleString() + ' MP';
        autoMpValue.style.color = 'var(--accent-gold)';
    } else {
        autoMpValue.textContent = priceOther > 0 ? '시세 입력 필요' : '—';
        autoMpValue.style.color = 'var(--text-muted)';
    }
}

// ─── blur 정규화 ──────────────────────────────────────────────────────────────
function normalizeOnBlur(input) {
    input.addEventListener('blur', () => {
        const val = parseKoreanNumber(input.value);
        if (val > 0) input.value = val.toLocaleString();
    });
}

// ─── 주계산 로직 ──────────────────────────────────────────────────────────────
function calculateDiff() {
    const priceCurr   = parseKoreanNumber(inputPriceCurr.value);
    const priceOther  = parseKoreanNumber(inputPriceOther.value);
    const rateMpPrev  = parseFloat(inputRateMpPrev.value) || 0;
    const rateMp      = parseFloat(inputRateMp.value) || 0;
    const rateCash    = parseFloat(inputRateCash.value) || 0;
    const feeCash     = (parseFloat(inputFeeCash.value) || 0) / 100;
    const feeMp       = (parseFloat(inputFeeMp.value)   || 0) / 100;

    // 필요 메포 계산 시 적용할 시세 (전날 시세가 우선, 없으면 현재 시세)
    const rateMpForCalc = rateMpPrev > 0 ? rateMpPrev : rateMp;
    const neededMp      = getNeededMp(rateMpForCalc);

    refreshAutoMpReadout(rateMpForCalc);

    // 필수값(두 아이템 가격) 미입력 시 결과 숨김
    if (priceCurr <= 0 || priceOther <= 0) {
        resultPlaceholder.classList.remove('hidden');
        resultContent.classList.add('hidden');
        return;
    }

    resultPlaceholder.classList.add('hidden');
    resultContent.classList.remove('hidden');

    // 노트 업데이트
    noteFeeCash.textContent = (feeCash * 100).toFixed(1);
    noteFeeMp.textContent   = (feeMp   * 100).toFixed(1);

    // 시세 정보가 부족하여 단순 메소 비교만 가능한 경우인지 확인
    // 현재 메포 시세와 전날 메포 시세가 둘 다 없거나, 현금 시세가 없으면 단순 비교 모드
    const isSimpleMode = (!rateMp && !rateMpPrev) || !rateCash;

    // UI 초기화 (dimmed 클래스 및 텍스트 리셋)
    const routeADetailItems = document.querySelectorAll('.route-a .detail-item');
    const routeBDetailItems = document.querySelectorAll('.route-b .detail-item');
    
    routeADetailItems.forEach(el => el.classList.remove('dimmed'));
    routeBDetailItems.forEach(el => el.classList.remove('dimmed'));

    if (isSimpleMode) {
        // ── 단순 메소 비교 모드 ──
        // 경로 A: 현재 월드 직접 구매
        const routeANomMeso = priceCurr / (1 - feeCash);
        
        // 경로 B: 타 월드 우회 구매
        // 단순 비교 시에는 메포 계산이 불가능하므로, 10% 수수료가 메소 기준으로 바로 가산된다고 가정 (타서버 가격 * 1.1)
        const routeBRealMeso = priceOther * 1.1; 
        const routeBNomMeso  = routeBRealMeso / (1 - feeCash);

        // UI 렌더링
        routeAMesoReal.textContent    = toKoreanMeso(priceCurr);
        routeAMesoNominal.textContent = toKoreanMeso(routeANomMeso);
        routeACash.innerHTML          = `<span class="dimmed-text">시세 입력 필요</span>`;
        
        // 경로 A 카드에서 현금 항목에 dimmed 추가
        document.querySelector('.route-a .detail-item.total').classList.add('dimmed');

        routeBMesoItem.textContent    = toKoreanMeso(priceOther);
        routeBMp.innerHTML            = `<span class="dimmed-text">시세 입력 필요</span>`;
        routeBMesoToMp.innerHTML      = `<span class="dimmed-text">시세 입력 필요</span>`;
        routeBMesoReal.textContent    = toKoreanMeso(routeBRealMeso) + ' (수수료 10% 포함)';
        routeBMesoNominal.textContent = toKoreanMeso(routeBNomMeso);
        routeBCash.innerHTML          = `<span class="dimmed-text">시세 입력 필요</span>`;

        // 경로 B 카드에서 메포 관련 및 현금 항목에 dimmed 추가
        routeBDetailItems[1].classList.add('dimmed'); // 필요 MP
        routeBDetailItems[2].classList.add('dimmed'); // 환전용 메소
        routeBDetailItems[5].classList.add('dimmed'); // 필요 현금

        // 최종 판정 (메소 기준)
        const diffMeso = priceCurr - routeBRealMeso;
        if (diffMeso > 0) {
            recommendCard.className       = 'recommend-card recommend-b';
            recommendTitle.textContent    = '타 월드 우회 구매가 메소 기준으로 더 저렴합니다! 🎉';
            recommendTitle.style.color    = 'var(--color-green)';
            recommendDesc.textContent     = `수수료 10%를 포함해도 타 서버의 가격이 더 저렴합니다. 시세를 입력하면 현금 기준 분석이 가능합니다.`;
            savingsValue.textContent      = toKoreanMeso(diffMeso);
            savingsValue.style.color      = 'var(--accent-gold)';
        } else if (diffMeso < 0) {
            recommendCard.className       = 'recommend-card recommend-a';
            recommendTitle.textContent    = '현재 월드 직접 구매가 메소 기준으로 더 저렴합니다! 💰';
            recommendTitle.style.color    = 'var(--accent-orange)';
            recommendDesc.textContent     = `수수료 10%를 가산하면 현재 서버의 직접 구매 비용이 더 저렴합니다.`;
            savingsValue.textContent      = toKoreanMeso(Math.abs(diffMeso));
            savingsValue.style.color      = 'var(--color-red)';
        } else {
            recommendCard.className       = 'recommend-card recommend-equal';
            recommendTitle.textContent    = '두 경로의 메소 비용이 동일합니다. ⚖️';
            recommendTitle.style.color    = '#FFF';
            recommendDesc.textContent     = '수수료 10%를 더한 타 서버의 메소 가격이 현재 월드 아이템 가격과 완전히 일치합니다.';
            savingsValue.textContent      = '0 메소';
            savingsValue.style.color      = 'var(--text-secondary)';
        }

    } else {
        // ── 정밀 현금 비교 모드 ──
        // 경로 A: 현재 월드 직접 구매
        const routeANomMeso = priceCurr / (1 - feeCash);
        const routeACashAmt = routeANomMeso * (rateCash / 1e8);

        // 경로 B: 타 월드 아이템 구매 (메소 + 메포 복합 조달)
        // ① 필요한 MP를 얻기 위해 현재 월드 메소마켓에 올려야 할 실질 메소
        const mesoToMp = neededMp > 0
            ? neededMp / ((rateMp / 1e8) * (1 - feeMp))
            : 0;
        // ② 인벤토리에 총 확보해야 할 실질 메소 = 아이템 가격 + MP 환전용 메소
        const routeBRealMeso = priceOther + mesoToMp;
        // ③ 현금 구매 수수료 차감 방식: 명목 메소 = 실질 메소 / (1 - feeCash)
        const routeBNomMeso  = routeBRealMeso / (1 - feeCash);
        const routeBCashAmt  = routeBNomMeso * (rateCash / 1e8);

        // UI 렌더링
        routeAMesoReal.textContent    = toKoreanMeso(priceCurr);
        routeAMesoNominal.textContent = toKoreanMeso(routeANomMeso);
        routeACash.textContent        = toWon(routeACashAmt);

        routeBMesoItem.textContent    = toKoreanMeso(priceOther);
        routeBMp.textContent          = toMP(neededMp);
        routeBMesoToMp.textContent    = toKoreanMeso(mesoToMp);
        routeBMesoReal.textContent    = toKoreanMeso(routeBRealMeso);
        routeBMesoNominal.textContent = toKoreanMeso(routeBNomMeso);
        routeBCash.textContent        = toWon(routeBCashAmt);

        // 최종 판정 (현금 기준)
        const diff = routeACashAmt - routeBCashAmt;
        if (diff > 0) {
            recommendCard.className       = 'recommend-card recommend-b';
            recommendTitle.textContent    = '타 월드 우회 구매가 더 저렴합니다! 🎉';
            recommendTitle.style.color    = 'var(--color-green)';
            recommendDesc.textContent     = `메소와 메포를 함께 조달해 타 월드에서 구매하면 현서버 직접 구매보다 현금을 절약할 수 있습니다.`;
            savingsValue.textContent      = toWon(diff);
            savingsValue.style.color      = 'var(--accent-gold)';
        } else if (diff < 0) {
            recommendCard.className       = 'recommend-card recommend-a';
            recommendTitle.textContent    = '현재 월드 직접 구매가 더 저렴합니다! 💰';
            recommendTitle.style.color    = 'var(--accent-orange)';
            recommendDesc.textContent     = `메포 조달 비용까지 합산하면 타 월드 우회 구매보다 현서버 직접 구매가 더 유리합니다.`;
            savingsValue.textContent      = toWon(Math.abs(diff));
            savingsValue.style.color      = 'var(--color-red)';
        } else {
            recommendCard.className       = 'recommend-card recommend-equal';
            recommendTitle.textContent    = '두 경로의 비용이 동일합니다. ⚖️';
            recommendTitle.style.color    = '#FFF';
            recommendDesc.textContent     = '수수료와 환전 비율을 계산한 결과 어느 쪽을 선택해도 동일한 비용이 발생합니다.';
            savingsValue.textContent      = '0 원';
            savingsValue.style.color      = 'var(--text-secondary)';
        }
    }
}

// ─── 이벤트 리스너 ────────────────────────────────────────────────────────────

// 현재 월드 가격 - 한글 readout 포함
inputPriceCurr.addEventListener('input', () => {
    readoutPriceCurr.textContent = toKoreanMeso(parseKoreanNumber(inputPriceCurr.value));
    calculateDiff();
});
normalizeOnBlur(inputPriceCurr);

// 타 월드 가격 - 한글 readout + 자동 MP 역산 갱신
inputPriceOther.addEventListener('input', () => {
    readoutPriceOther.textContent = toKoreanMeso(parseKoreanNumber(inputPriceOther.value));
    calculateDiff();
});
normalizeOnBlur(inputPriceOther);

// 수동 MP 덮어쓰기 입력
inputExtraMp.addEventListener('input', calculateDiff);
normalizeOnBlur(inputExtraMp);

// 나머지 수치 입력
[inputRateMpPrev, inputRateMp, inputRateCash, inputFeeCash, inputFeeMp].forEach(el => {
    el.addEventListener('input', calculateDiff);
});

// 초기화 버튼
btnReset.addEventListener('click', () => {
    form.reset();
    inputFeeMp.value = '1.0';
    readoutPriceCurr.textContent  = '0 메소';
    readoutPriceOther.textContent = '0 메소';
    autoMpValue.textContent       = '—';
    autoMpValue.style.color       = 'var(--text-muted)';
    resultPlaceholder.classList.remove('hidden');
    resultContent.classList.add('hidden');
});

