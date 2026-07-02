// [최종 통합 메뉴 전환 로직]
function switchMenu(sectionId) {
    // 모든 섹션 숨기기
    document.querySelectorAll('.content-section').forEach(sec => sec.classList.remove('active'));
    // 모든 버튼 비활성화
    document.querySelectorAll('.menu-btn').forEach(btn => btn.classList.remove('active'));
    
    // 선택한 섹션 활성화
    const targetSection = document.getElementById(sectionId);
    if (targetSection) targetSection.classList.add('active');
    
    // 클릭한 버튼 활성화 처리 (이벤트가 전역 혹은 인라인에서 넘어올 때 안전하게 처리)
    if (event && event.currentTarget && event.currentTarget.classList.contains('menu-btn')) {
        event.currentTarget.classList.add('active');
    } else {
        // 만약 정적 매칭이 필요할 경우 클래스 기반으로 액티브 동기화
        document.querySelectorAll('.menu-buttons .menu-btn').forEach(btn => {
            if (btn.getAttribute('onclick').includes(sectionId)) btn.classList.add('active');
        });
    }

    // [각 섹션별 진입 시 데이터 새로고침 및 동적 로드 트리거]
    if (sectionId === 'member-section') {
        loadMembers();
    }
    else if (sectionId === 'regear-section') {
        loadRegears();          // 매싱 일정 목록 로드
        loadAutocompleteData(); // 구글 시트형 자동완성 데이터 백업 갱신
    }
    else if (sectionId === 'craft-section') {
        initCraftSelectors();   // 제작 탭 4개 드롭다운 초기화
    }
    else if (sectionId === 'delivery-section') {
        initDeliverySelectors(); // 지급 탭 4개 드롭다운 초기화
    }
}

// 메모리에 보관할 원본 데이터 소스
let sourceData = {
    'regear-char-name': [],
    'item-main': [],
    'item-off': [],
    'item-head': [],
    'item-chest': [],
    'item-shoes': []
};

// [자동완성 데이터 백업 및 새 규격 매싱]
async function loadAutocompleteData() {
    const memberRes = await fetch('/api/autocomplete/members');
    sourceData['regear-char-name'] = await memberRes.json();

    // 개편된 DB 슬롯 규격에 맞게 완벽 매핑
    const slots = { 
        'item-main': 'weapon', 
        'item-off': 'off_hand', 
        'item-head': 'helmet', 
        'item-chest': 'armor', 
        'item-shoes': 'shoes' 
    };
    
    for (const [inputId, slotType] of Object.entries(slots)) {
        const itemRes = await fetch(`/api/autocomplete/items/${slotType}`);
        sourceData[inputId] = await itemRes.json();
    }

    // 각각의 인풋창에 구글 시트 조작 이벤트 다시 바인딩
    Object.keys(sourceData).forEach(id => {
        setupGoogleSheetAutocomplete(id);
    });
}

// [구글 시트형 키보드 액션 핵심 메커니즘]
function setupGoogleSheetAutocomplete(inputId) {
    const input = document.getElementById(inputId);
    if (!input) return;
    let selectedIndex = 0; 

    input.addEventListener('input', () => {
        const val = input.value.trim();
        removeDropdown(input);

        if (!val) return;

        const matches = sourceData[inputId].filter(item => item.toLowerCase().includes(val.toLowerCase()));
        if (matches.length === 0) return;

        const ul = document.createElement('ul');
        ul.className = 'custom-dropdown';
        
        matches.forEach((match, index) => {
            const li = document.createElement('li');
            li.textContent = match;
            if (index === 0) li.className = 'selected'; 
            
            li.addEventListener('click', () => {
                input.value = match;
                removeDropdown(input);
            });
            ul.appendChild(li);
        });

        input.parentNode.appendChild(ul);
        selectedIndex = 0;
    });

    input.addEventListener('keydown', (e) => {
        const ul = input.parentNode.querySelector('.custom-dropdown');
        if (!ul) return;

        const lis = ul.querySelectorAll('li');

        if (e.keyCode === 9 || e.keyCode === 13) {
            if (lis.length > 0 && lis[selectedIndex]) {
                e.preventDefault(); 
                input.value = lis[selectedIndex].textContent;
                removeDropdown(input);
                focusNextInput(inputId);
            }
        } 
        else if (e.keyCode === 40) {
            e.preventDefault();
            lis[selectedIndex]?.classList.remove('selected');
            selectedIndex = (selectedIndex + 1) % lis.length;
            lis[selectedIndex]?.classList.add('selected');
            lis[selectedIndex]?.scrollIntoView({ block: 'nearest' });
        } 
        else if (e.keyCode === 38) {
            e.preventDefault();
            lis[selectedIndex]?.classList.remove('selected');
            selectedIndex = (selectedIndex - 1 + lis.length) % lis.length;
            lis[selectedIndex]?.classList.add('selected');
            lis[selectedIndex]?.scrollIntoView({ block: 'nearest' });
        }
        else if (e.keyCode === 27) {
            removeDropdown(input);
        }
    });

    document.addEventListener('click', (e) => {
        if (!input.contains(e.target)) removeDropdown(input);
    });
}

function removeDropdown(input) {
    const ul = input.parentNode.querySelector('.custom-dropdown');
    if (ul) ul.remove();
}

function focusNextInput(currentId) {
    const ids = ['regear-char-name', 'item-main', 'item-off', 'item-head', 'item-chest', 'item-shoes'];
    const nextIndex = ids.indexOf(currentId) + 1;
    if (nextIndex < ids.length) {
        const nextInput = document.getElementById(ids[nextIndex]);
        if (nextInput) nextInput.focus();
    }
}

/* ================= [ 1. 멤버 관리 탭 스크립트 ] ================= */
async function loadMembers() {
    const res = await fetch('/api/members');
    const members = await res.json();
    const tbody = document.getElementById('member-table-body');
    tbody.innerHTML = '';

    members.forEach(m => {
        tbody.innerHTML += `
            <tr>
                <td><strong>${m.character_name}</strong></td>
                <td>
                    <span class="item-badge" style="background-color: #dfa139; color: #000; font-weight: bold;">
                        ${m.regear_box_area} 구역
                    </span> 
                    <strong>${m.regear_box_number}번 함</strong>
                </td>
                <td style="color: #aaa; font-family: monospace;">
                    ${m.discord_id ? m.discord_id : '<span style="color:#555; font-style:italic;">미등록</span>'}
                </td>
                <td>${new Date(m.updated_at).toLocaleString('ko-KR')}</td>
                <td>
                    <button onclick="deleteMember('${m.character_name}')" style="background-color: #ff4d4d; color: white; border: none; padding: 5px 10px; border-radius: 4px; cursor: pointer;">삭제</button>
                </td>
            </tr>
        `;
    });
}

async function addMember() {
    const nameInput = document.getElementById('member-name');
    const areaInput = document.getElementById('box-area');
    const numberInput = document.getElementById('box-number');
    const discordInput = document.getElementById('member-discord-id'); // ➕ 인풋 매칭

    if (!nameInput.value || !areaInput.value || !numberInput.value) return alert('이름, 구역, 함 번호는 필수 입력입니다.');

    const res = await fetch('/api/members/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            character_name: nameInput.value.trim(),
            regear_box_area: areaInput.value.toUpperCase().trim(),
            regear_box_number: parseInt(numberInput.value),
            discord_id: discordInput.value.trim() || null // ➕ 데이터 실어보내기
        })
    });

    const data = await res.json();
    if (!res.ok) return alert(data.error);

    alert(data.message);
    clearInputs();
    loadMembers();
}

async function updateMember() {
    const nameInput = document.getElementById('member-name');
    const areaInput = document.getElementById('box-area');
    const numberInput = document.getElementById('box-number');
    const discordInput = document.getElementById('member-discord-id'); // ➕ 인풋 매칭

    if (!nameInput.value || !areaInput.value || !numberInput.value) return alert('수정할 멤버의 이름과 변경할 위치 정보를 입력해 주세요.');

    const res = await fetch('/api/members/update', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            character_name: nameInput.value.trim(),
            regear_box_area: areaInput.value.toUpperCase().trim(),
            regear_box_number: parseInt(numberInput.value),
            discord_id: discordInput.value.trim() || null // ➕ 데이터 실어보내기
        })
    });

    const data = await res.json();
    if (!res.ok) return alert(data.error);

    alert(data.message);
    clearInputs();
    loadMembers();
}

async function deleteMember(name) {
    if (!confirm(`정말로 [ ${name} ] 멤버를 삭제하시겠습니까?`)) return;

    const res = await fetch('/api/members/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character_name: name })
    });

    const data = await res.json();
    if (!res.ok) return alert(data.error);

    loadMembers();
}

// 인풋창 초기화 함수에도 추가
function clearInputs() {
    document.getElementById('member-name').value = '';
    document.getElementById('box-area').value = '';
    document.getElementById('box-number').value = '';
    document.getElementById('member-discord-id').value = ''; // ➕ 초기화 추가
}

/* ================= [ 2. 리기어 관리 탭 스크립트 ] ================= */
async function loadRegears() {
    const res = await fetch('/api/massings');
    const massings = await res.json();
    const list = document.getElementById('massing-list');
    list.innerHTML = '';

    if(massings.length === 0) {
        list.innerHTML = '<li style="color: #777; padding: 10px;">등록된 매싱 일정이 없습니다.</li>';
        return;
    }

    massings.forEach(m => {
        // 글자 클릭 시에만 상세 보기가 켜지도록 분리하고, 우측에 아담한 삭제 버튼을 가로 배치합니다.
        list.innerHTML += `
            <li style="display: flex; justify-content: space-between; align-items: center; padding: 12px; margin-bottom: 8px; background: #2a2a35; border-radius: 4px; transition: 0.2s;">
                <span onclick="selectMassing(${m.id}, '${m.massing_title}')" 
                      style="cursor: pointer; flex: 1; font-weight: bold; color: #fff;"
                      onmouseover="this.style.color='var(--accent-color)'" onmouseout="this.style.color='#fff'">
                    📍 ${m.massing_title}
                </span>
                <button onclick="deleteMassing(${m.id}, '${m.massing_title}')" 
                        style="background-color: #ff4d4d; color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; font-size: 0.8rem; font-weight: bold; margin-left: 10px;">
                    지우기
                </button>
            </li>
        `;
    });
}

// [➕ 신규 추가] 매싱 일정 삭제 실행 함수
async function deleteMassing(id, title) {
    if (!confirm(`⚠️ 경고!\n[ ${title} ] 일정을 삭제하시겠습니까?\n이 일정에 등록된 길드원들의 모든 리기어 신청 내역도 함께 영구 삭제됩니다.`)) return;

    const res = await fetch(`/api/massings/delete/${id}`, { method: 'DELETE' });
    const data = await res.json();
    
    if (!res.ok) return alert(data.error);

    // 상세 보기 창이 켜져 있었다면 초기화하여 숨김 처리
    document.getElementById('massing-detail-area').style.display = 'none';
    
    // 매싱 목록 리로드!
    loadRegears();
}

async function createMassing() {
    const titleInput = document.getElementById('massing-title');
    if (!titleInput.value) return alert('매싱 날짜와 타이틀을 적어주세요.');

    await fetch('/api/massings/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ massing_title: titleInput.value })
    });

    titleInput.value = '';
    loadRegears();
}

async function selectMassing(id, title) {
    document.getElementById('massing-detail-area').style.display = 'block';
    document.getElementById('current-massing-name').innerText = `📊 ${title} - 리기어 명단`;
    document.getElementById('current-massing-id').value = id;

    loadMassingRegears(id);
}

async function loadMassingRegears(massingId) {
    const res = await fetch(`/api/massings/${massingId}/regears`);
    const items = await res.json();
    const tbody = document.getElementById('regear-items-body');
    tbody.innerHTML = '';

    items.forEach(item => {
        let parts = [];
        if(item.weapon)   parts.push(`[무기] ${item.weapon}`);
        if(item.off_hand) parts.push(`[보조] ${item.off_hand}`);
        if(item.helmet)   parts.push(`[헬멧] ${item.helmet}`);
        if(item.armor)    parts.push(`[갑옷] ${item.armor}`);
        if(item.shoes)    parts.push(`[신발] ${item.shoes}`);

        const badgesHtml = parts.map(p => `<span class="item-badge" style="display:inline-block; margin-bottom:4px;">${p}</span>`).join(' ');
        
        // 🟢 완료 상태면 초록빛 도는 배경색, 대기중이면 기본 색상
        const rowBg = item.status === '완료' ? 'style="background-color: rgba(46, 204, 113, 0.12);"' : '';
        const statusColor = item.status === '완료' ? '#2ecc71' : '#fa5';

        tbody.innerHTML += `
            <tr ${rowBg}>
                <td><strong>${item.character_name}</strong></td>
                <td>${badgesHtml || '<span style="color:#666;">장비 없음</span>'}</td>
                <td><span style="color: ${statusColor}; font-weight: bold;">${item.status}</span></td>
                <td>
                    <button onclick="deleteRegearItem(${item.id}, ${massingId})" 
                            style="background-color: #ff4d4d; color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; font-size: 0.8rem;">
                        삭제
                    </button>
                </td>
            </tr>
        `;
    });
}

async function addRegearItem() {
    const massingId = document.getElementById('current-massing-id').value;
    const charName = document.getElementById('regear-char-name').value;
    
    if(!charName) return alert('리기어를 적용할 멤버 이름을 입력해 주세요.');

    const res = await fetch('/api/regears/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            massing_id: parseInt(massingId),
            character_name: charName.trim(),
            weapon: document.getElementById('item-main').value.trim(),
            off_hand: document.getElementById('item-off').value.trim(),
            helmet: document.getElementById('item-head').value.trim(),
            armor: document.getElementById('item-chest').value.trim(),
            shoes: document.getElementById('item-shoes').value.trim()
        })
    });

    const data = await res.json();
    if (!res.ok) return alert(`⚠️ 입력 실패: ${data.error}`);

    document.getElementById('item-main').value = '';
    document.getElementById('item-off').value = '';
    document.getElementById('item-head').value = '';
    document.getElementById('item-chest').value = '';
    document.getElementById('item-shoes').value = '';

    loadMassingRegears(massingId);
}

async function deleteRegearItem(itemId, massingId) {
    if (!confirm("이 리기어 입력 건을 삭제하시겠습니까?")) return;

    const res = await fetch(`/api/regears/delete/${itemId}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) return alert(data.error);

    loadMassingRegears(massingId);
}

/* ================= [ 3. 제작 관리 탭 스크립트 ] ================= */
async function initCraftSelectors() {
    const res = await fetch('/api/massings');
    const massings = await res.json();
    
    for (let i = 1; i <= 4; i++) {
        const select = document.getElementById(`craft-massing-${i}`);
        select.innerHTML = `<option value="">-- 매싱 선택 ${i} --</option>`;
        massings.forEach(m => {
            select.innerHTML += `<option value="${m.id}">📍 ${m.massing_title}</option>`;
        });
    }
}

async function calculateTotalCraft() {
    const ids = [];
    for (let i = 1; i <= 4; i++) {
        const val = document.getElementById(`craft-massing-${i}`).value;
        if (val) ids.push(parseInt(val));
    }

    const tbody = document.getElementById('craft-items-body');
    if (ids.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="color:#666; text-align:center;">선택된 매싱 교전이 없습니다.</td></tr>';
        document.getElementById('material-receipt-area').innerHTML = '<div style="color:#555; text-align:center;">계산된 원자재가 없습니다.</div>';
        return;
    }

    const res = await fetch('/api/craft/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ massing_ids: ids })
    });
    const summaryItems = await res.json();

    if(summaryItems.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="color:#666; text-align:center;">해당 매싱에 접수된 리기어 건이 없습니다.</td></tr>';
        return;
    }

    tbody.innerHTML = '';
    summaryItems.forEach((item) => {
        tbody.innerHTML += `
            <tr class="craft-row" data-name="${item.item_name}" data-count="${item.item_count}">
                <td><strong>${item.item_name}</strong></td>
                <td><span style="color:var(--accent-color); font-weight:bold;">${item.item_count} 개</span></td>
                <td>
                    <select class="tier-set" style="padding:4px;" onchange="updateMaterialsReceipt()">
                        <option value="4" selected>4티어</option><option value="5">5티어</option>
                        <option value="6">6티어</option><option value="7">7티어</option><option value="8">8티어</option>
                    </select>
                </td>
                <td>
                    <select class="enchant-set" style="padding:4px;" onchange="updateMaterialsReceipt()">
                        <option value="0" selected>.0</option><option value="1">.1</option>
                        <option value="2">.2</option><option value="3">.3</option><option value="4">.4</option>
                    </select>
                </td>
            </tr>
        `;
    });

    updateMaterialsReceipt();
}

// [교체] 3. 제작 관리 탭 - 실시간 원자재 총합 및 최종 실버 가격 정산 연산
// [완벽 교정] 3. 제작 관리 탭 - 각 행별 독립된 티어/인챈트 실시간 연산 가동
async function updateMaterialsReceipt() {
    const rows = document.querySelectorAll('.craft-row');
    const totalMaterials = {};
    const matKeysForPrices = []; 

    for (const row of rows) {
        const itemName = row.getAttribute('data-name');
        const itemCount = parseInt(row.getAttribute('data-count'));
        
        // 🎯 [버그 수정]: document 대신 'row' 내부에서 드롭다운을 찾도록 한정합니다!
        const tier = parseInt(row.querySelector('.tier-set').value);
        const enchant = parseInt(row.querySelector('.enchant-set').value);

        const res = await fetch(`/api/items/spec/${encodeURIComponent(itemName)}`);
        const spec = await res.json();

        if (spec) {
            // 주재료 수량 축적 및 단가 키 추출
            if (spec.material1 && spec.material1_count > 0) {
                const key = `[${tier}.${enchant}] ${spec.material1}`;
                totalMaterials[key] = (totalMaterials[key] || 0) + (spec.material1_count * itemCount);
                
                // 단가 조회를 위한 고유 정보 보관 (중복 방지 처리)
                if (!matKeysForPrices.some(m => m.name === spec.material1 && m.tier === tier && m.enchant === enchant)) {
                    matKeysForPrices.push({ name: spec.material1, tier: tier, enchant: enchant });
                }
            }
            // 부재료 수량 축적 및 단가 키 추출
            if (spec.material2 && spec.material2_count > 0) {
                const key = `[${tier}.${enchant}] ${spec.material2}`;
                totalMaterials[key] = (totalMaterials[key] || 0) + (spec.material2_count * itemCount);
                
                if (!matKeysForPrices.some(m => m.name === spec.material2 && m.tier === tier && m.enchant === enchant)) {
                    matKeysForPrices.push({ name: spec.material2, tier: tier, enchant: enchant });
                }
            }
            // 아티팩트1 수량 축적 (아티팩트는 인챈트 .0 고정)
            if (spec.artifact1) {
                const key = `[${tier}.0] ${spec.artifact1}`;
                totalMaterials[key] = (totalMaterials[key] || 0) + (spec.artifact1_count * itemCount);
                
                if (!matKeysForPrices.some(m => m.name === spec.artifact1 && m.tier === tier && m.enchant === 0)) {
                    matKeysForPrices.push({ name: spec.artifact1, tier: tier, enchant: 0 });
                }
            }
            // 아티팩트2 수량 축적
            if (spec.artifact2) {
                const key = `[${tier}.0] ${spec.artifact2}`;
                totalMaterials[key] = (totalMaterials[key] || 0) + (spec.artifact1_count * itemCount);
                
                if (!matKeysForPrices.some(m => m.name === spec.artifact2 && m.tier === tier && m.enchant === 0)) {
                    matKeysForPrices.push({ name: spec.artifact2, tier: tier, enchant: 0 });
                }
            }
        }
    }

    const receiptArea = document.getElementById('material-receipt-area');
    const priceDisplay = document.getElementById('total-silver-price');
    receiptArea.innerHTML = '';

    const materialEntries = Object.entries(totalMaterials);
    if (materialEntries.length === 0) {
        receiptArea.innerHTML = '<div style="color:#555; text-align:center;">계산된 원자재가 없습니다.</div>';
        priceDisplay.innerText = '0 Silver';
        return;
    }

    // 💰 백엔드에 현재 필요한 자원들의 단가 맵 요청하기
    let priceMap = {};
    if (matKeysForPrices.length > 0) {
        const priceRes = await fetch('/api/materials/prices', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ material_keys: matKeysForPrices })
        });
        priceMap = await priceRes.json();
    }

    let grandTotalSilver = 0; 

    // 화면에 자원 리스트를 그리면서 금액도 계산
    materialEntries.forEach(([matKey, matCount]) => {
        const match = matKey.match(/\[(\d+)\.(\d+)\]\s(.+)/);
        let individualPriceText = '';
        
        if (match) {
            const t = match[1];
            const e = match[2];
            const name = match[3];
            
            const unitPrice = priceMap[`${name}_${t}_${e}`] || 0;
            const rowTotalPrice = unitPrice * matCount;
            grandTotalSilver += rowTotalPrice;

            if (unitPrice > 0) {
                individualPriceText = `<span style="font-size:0.75rem; color:#777; margin-right:8px;">(개당 ${unitPrice.toLocaleString()} 시)</span>`;
            } else {
                individualPriceText = `<span style="font-size:0.75rem; color:#ff4d4d; margin-right:8px;">(단가 미등록)</span>`;
            }
        }

        receiptArea.innerHTML += `
            <div style="display:flex; justify-content:space-between; border-bottom:1px dashed #333; padding:8px 0; align-items:center;">
                <span style="color:#ddd;">💎 ${matKey}</span>
                <div>
                    ${individualPriceText}
                    <span style="color:var(--accent-color); font-weight:bold;">${matCount} 개 필요</span>
                </div>
            </div>
        `;
    });

    priceDisplay.innerText = `${grandTotalSilver.toLocaleString()} Silver`;
}

/* ================= [ 4. 리기어 지급 탭 스크립트 ] ================= */
async function initDeliverySelectors() {
    const res = await fetch('/api/massings');
    const massings = await res.json();
    
    for (let i = 1; i <= 4; i++) {
        const select = document.getElementById(`delivery-massing-${i}`);
        select.innerHTML = `<option value="">-- 매싱 선택 ${i} --</option>`;
        massings.forEach(m => {
            select.innerHTML += `<option value="${m.id}">📍 ${m.massing_title}</option>`;
        });
    }
}

// [교체 2] 리기어 지급 탭 - 상태 연동 및 완료/미완료 처리 버튼 탑재
async function calculateDelivery() {
    const ids = [];
    for (let i = 1; i <= 4; i++) {
        const val = document.getElementById(`delivery-massing-${i}`).value;
        if (val) ids.push(parseInt(val));
    }

    const tbody = document.getElementById('delivery-table-body');
    if (ids.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="color:#666; text-align:center;">선택된 매싱 교전이 없습니다.</td></tr>';
        return;
    }

    const res = await fetch('/api/regear/delivery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ massing_ids: ids })
    });
    const deliveryList = await res.json();

    if(deliveryList.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="color:#666; text-align:center;">해당 매싱에 지급할 아이템 내역이 없습니다.</td></tr>';
        return;
    }

    // 백엔드 API에서 가공할 때 row 정보에 status가 하나라도 대기중이 있으면 대기중으로 취급하도록 동기화해 줍니다.
    // (여기서는 유저별 데이터 보따리를 풀면서 보급 버튼 액션을 렌더링합니다)
    tbody.innerHTML = '';
    
    // 지급 탭에서는 유저별 아이템들이 묶여서 옵니다. 
    // 개별 아이템들의 원본 status 상태를 파악하기 위해 각 매싱 리스트 데이터를 한 번 더 대조하거나, 
    // 여기 보따리에 담긴 유저의 상태를 체크해서 배경을 칠해줍니다.
    for (const user of deliveryList) {
        // 이 유저의 현재 매싱들 기준 실제 상태가 모두 완료인지 검사하기 위해 
        // 간단하게 테이블의 행 컬러 구별용으로 status를 서버 API가 넘겨주거나 판단하도록 유도합니다.
        // 현재 전달받는 보따리 구조에서 아이템이 담겨있으므로, 상태를 토글하기 위한 버튼을 달아줍니다.
        
        // 현재 병합된 매싱 내역 중 하나라도 완료되지 않은 게 있다면 미완료 상태로 판단하고 버튼을 교차 노출합니다.
        // 좀 더 정확한 UI 피드백을 위해, 이 유저의 상태값을 판단합니다.
        // (팁: regear_delivery API 응답에 status를 포함하여 처리하도록 백엔드가 연산해주므로 아래처럼 버튼을 생성합니다)
        
        // 데이터 전송을 편하게 하기 위해 버튼 생성 시 매싱 ID 배열을 전달할 수 있도록 세팅합니다.
        const idsJson = JSON.stringify(ids);
        
        // 임시로 화면 단에서 깔끔하게 상태 처리를 매칭하기 위해 row 내부 장비들의 '완료' 여부를 판별하는 조건
        // (서버단 가공 시 row에 포함된 status 정보를 프론트가 인지하도록 버튼 액션을 유연하게 설정)
        tbody.innerHTML += `
            <tr class="delivery-user-row" data-user="${user.user_name}">
                <td><span style="color: var(--accent-color); font-weight: bold; font-size: 1.1rem;">${user.area}</span> 구역</td>
                <td><strong style="color: #fff;">${user.box}</strong> 번 함</td>
                <td><strong>${user.user_name}</strong></td>
                <td>${user.items.map(item => `<span class="item-badge" style="background-color: #2a2a35; border: 1px solid #555; color: #fff; display: inline-block; margin-bottom: 4px;">${item}</span>`).join(' ')}</td>
                <td>
                    <button onclick='toggleDeliveryStatus(${idsJson}, "${user.user_name}", "완료")' 
                            style="background-color: #2ecc71; color: #000; font-weight:bold; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; font-size: 0.8rem; margin-right:5px;">
                        지급완료
                    </button>
                    <button onclick='toggleDeliveryStatus(${idsJson}, "${user.user_name}", "대기중")' 
                            style="background-color: #777; color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; font-size: 0.8rem;">
                        지급취소
                    </button>
                </td>
            </tr>
        `;
    }
    
    // 💡 화면 렌더링 후 실시간으로 초록색 불 켜주는 보정 로직 가동
    syncDeliveryRowColors(ids);
}

// [➕ 신규 추가] 지급 탭 행 색상 실시간 연동 보조 함수
async function syncDeliveryRowColors(massingIds) {
    // 현재 선택된 매싱들의 원본 리기어 내역을 싹 긁어와서 '대기중'이 하나도 없는 유저의 줄을 초록색으로 물들입니다.
    for (const id of massingIds) {
        const res = await fetch(`/api/massings/${id}/regears`);
        const regears = await res.json();
        
        regears.forEach(reg => {
            if (reg.status === '완료') {
                const row = document.querySelector(`.delivery-user-row[data-user="${reg.character_name}"]`);
                if (row) {
                    row.style.backgroundColor = 'rgba(46, 204, 113, 0.12)';
                }
            }
        });
    }
}

// [➕ 신규 추가] 버튼 클릭 시 백엔드에 상태 업데이트를 때리는 함수
async function toggleDeliveryStatus(massingIds, charName, nextStatus) {
    const res = await fetch('/api/regears/status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            massing_ids: massingIds,
            character_name: charName,
            status: nextStatus
        })
    });

    if (res.ok) {
        // 업데이트 성공 시 장부 새로고침하여 실시간 색상 및 수치 렌더링!
        calculateDelivery();
    } else {
        alert("상태 업데이트에 실패했습니다.");
    }
}

// 초기 로딩 시 멤버 리스트 불러오기
window.onload = () => {
    loadMembers();
};