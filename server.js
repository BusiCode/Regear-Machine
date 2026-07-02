const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3002;

// DB 폴더 자동 생성 안전장치
if (!fs.existsSync('./db')) { fs.mkdirSync('./db'); }

// 미들웨어 설정 (JSON 파싱 및 정적 파일 서빙)
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// DB 연결
const db = new sqlite3.Database('./db/database.sqlite', (err) => {
    if (err) return console.error("DB 연결 실패:", err.message);
    console.log("SQLite 데이터베이스 연결 성공!");
});

// 테이블 초기화
db.serialize(() => {
    // 1. 멤버 리스트 테이블
    db.run(`CREATE TABLE IF NOT EXISTS members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        character_name TEXT NOT NULL UNIQUE,
        regear_box_area TEXT NOT NULL,
        regear_box_number INTEGER NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        discord_id TEXT UNIQUE
    )`);

    // 2. 매싱 리스트 테이블
    db.run(`CREATE TABLE IF NOT EXISTS massings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        massing_title TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // 3. 리기어 리스트 테이블
    db.run(`CREATE TABLE IF NOT EXISTS regear_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        massing_id INTEGER NOT NULL,
        character_name TEXT NOT NULL,
        weapon TEXT, off_hand TEXT, helmet TEXT, armor TEXT, shoes TEXT,
        status TEXT DEFAULT '대기중',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(massing_id) REFERENCES massings(id) ON DELETE CASCADE
    )`);

    // 4. 아이템 도감 테이블
    db.run(`CREATE TABLE IF NOT EXISTS items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_name TEXT NOT NULL UNIQUE,
        slot TEXT NOT NULL,
        material1 TEXT, material1_count INTEGER DEFAULT 0,
        material2 TEXT, material2_count INTEGER DEFAULT 0,
        artifact1 TEXT, artifact1_count INTEGER DEFAULT 0,
        artifact2 TEXT, artifact2_count INTEGER DEFAULT 0
    )`);

    // 5. 재료 장부 테이블
    db.run(`CREATE TABLE IF NOT EXISTS materials (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        material_name TEXT NOT NULL,
        tier INTEGER NOT NULL,
        enchant INTEGER NOT NULL,
        price INTEGER DEFAULT 0,
        UNIQUE(material_name, tier, enchant)
    )`);

    // 더미 도감 및 장부 데이터 채우기 (최초 1회)
    db.get("SELECT COUNT(*) as count FROM items", [], (err, row) => {
        if (row && row.count === 0) {
            const itemStmt = db.prepare(`INSERT INTO items (item_name, slot, material1, material1_count, material2, material2_count, artifact1) VALUES (?,?,?,?,?,?,?)`);
            itemStmt.run("베어포", "weapon", "주괴", 16, "가죽", 8, "적막한 도끼날");
            itemStmt.run("가디언 아머", "armor", "주괴", 16, null, 0, null);
            itemStmt.run("스콜라 두건", "helmet", "천", 8, null, 0, null);
            itemStmt.finalize();

            const matStmt = db.prepare(`INSERT INTO materials (material_name, tier, enchant, price) VALUES (?,?,?,?)`);
            matStmt.run("주괴", 8, 1, 15000);
            matStmt.run("가죽", 8, 1, 18000);
            matStmt.run("적막한 도끼날", 8, 1, 120000);
            matStmt.finalize();
        }
    });
});

/* ================= [ API 라우트 영역 ] ================= */

// 1. 멤버 리스트 조회
app.get('/api/members', (req, res) => {
    const query = `
        SELECT * FROM members 
        ORDER BY regear_box_area ASC, regear_box_number ASC
    `;

    db.all(query, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// 2. 멤버 신규 등록 (이름 중복 검사 포함)
app.post('/api/members/add', (req, res) => {
    const { character_name, regear_box_area, regear_box_number, discord_id } = req.body; // ➕ discord_id 수신

    db.get("SELECT character_name FROM members WHERE character_name = ?", [character_name], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (row) {
            return res.status(400).json({ error: "이미 존재하는 캐릭터 이름입니다. 수정을 이용해 주세요." });
        }

        // 🎯 쿼리에 discord_id 추가 매핑
        const query = `INSERT INTO members (character_name, regear_box_area, regear_box_number, discord_id) VALUES (?, ?, ?, ?)`;
        db.run(query, [character_name, regear_box_area, regear_box_number, discord_id], function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: "신규 멤버가 등록되었습니다." });
        });
    });
});

// 3. 멤버 정보 수정
app.put('/api/members/update', (req, res) => {
    const { character_name, regear_box_area, regear_box_number, discord_id } = req.body; // ➕ discord_id 수신
    
    // 🎯 UPDATE 구문에 discord_id = ? 추가
    const query = `
        UPDATE members 
        SET regear_box_area = ?, regear_box_number = ?, discord_id = ?, updated_at = CURRENT_TIMESTAMP 
        WHERE character_name = ?
    `;
    
    db.run(query, [regear_box_area, regear_box_number, discord_id, character_name], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) {
            return res.status(404).json({ error: "수정하려는 캐릭터를 찾을 수 없습니다." });
        }
        res.json({ message: "멤버 정보가 성공적으로 수정되었습니다." });
    });
});
// 4. 멤버 삭제
app.delete('/api/members/delete', (req, res) => {
    const { character_name } = req.body;
    db.run("DELETE FROM members WHERE character_name = ?", [character_name], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) {
            return res.status(404).json({ error: "삭제하려는 캐릭터를 찾을 수 없습니다." });
        }
        res.json({ message: "멤버가 삭제되었습니다." });
    });
});

// 5. 매싱 일정 전체 조회
app.get('/api/massings', (req, res) => {
    db.all("SELECT * FROM massings ORDER BY created_at DESC", [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// 6. 신규 매싱 일정 생성
app.post('/api/massings/add', (req, res) => {
    const { massing_title } = req.body;
    db.run("INSERT INTO massings (massing_title) VALUES (?)", [massing_title], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "새로운 매싱 일지가 생성되었습니다.", massing_id: this.lastID });
    });
});

// [➕ 신규 추가] 특정 매싱 일정 및 하위 리기어 내역 일괄 삭제 API
app.delete('/api/massings/delete/:id', (req, res) => {
    const massingId = req.params.id;
    
    db.run("DELETE FROM massings WHERE id = ?", [massingId], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) {
            return res.status(404).json({ error: "삭제하려는 매싱 일정을 찾을 수 없습니다." });
        }
        res.json({ success: true, message: "매싱 일정과 관련 리기어 내역이 모두 삭제되었습니다." });
    });
});

// 7. 특정 매싱의 리기어 내역 전체 조회
app.get('/api/massings/:id/regears', (req, res) => {
    const massingId = req.params.id;
    db.all("SELECT * FROM regear_items WHERE massing_id = ? ORDER BY character_name ASC", [massingId], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// 8. 특정 매싱에 멤버별 장비 세트 추가 (엄격한 데이터 검증 및 신규 컬럼명 반영 완료)
app.post('/api/regears/add', async (req, res) => {
    const { massing_id, character_name, weapon, off_hand, helmet, armor, shoes } = req.body;

    // 길드원 존재 여부 확인
    db.get("SELECT character_name FROM members WHERE character_name = ?", [character_name], (err, memberRow) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!memberRow) {
            return res.status(400).json({ error: `[${character_name}]님은 등록된 길드원이 아닙니다. 멤버 관리를 확인해 주세요.` });
        }

        const inputItems = [weapon, off_hand, helmet, armor, shoes].filter(Boolean);
        if (inputItems.length === 0) {
            return res.status(400).json({ error: "최소 하나 이상의 장비를 입력해야 합니다." });
        }

        // 아이템 도감 존재 여부 확인
        const placeholders = inputItems.map(() => '?').join(',');
        const itemQuery = `SELECT COUNT(*) as count FROM items WHERE item_name IN (${placeholders})`;

        db.get(itemQuery, inputItems, (err, itemRow) => {
            if (err) return res.status(500).json({ error: err.message });
            if (itemRow.count !== inputItems.length) {
                return res.status(400).json({ error: "도감(DB)에 존재하지 않는 잘못된 장비 이름이 포함되어 있습니다." });
            }

            // 개편된 컬럼명(weapon, off_hand, helmet, armor, shoes)으로 안전하게 삽입
            const insertQuery = `INSERT INTO regear_items (massing_id, character_name, weapon, off_hand, helmet, armor, shoes) 
                                 VALUES (?, ?, ?, ?, ?, ?, ?)`;
            
            db.run(insertQuery, [
                massing_id, 
                character_name, 
                weapon || null, 
                off_hand || null, 
                helmet || null, 
                armor || null, 
                shoes || null
            ], function(err) {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: "장비 내역이 성공적으로 검증 및 추가되었습니다." });
            });
        });
    });
});

// 9. 특정 장비 내역 삭제
app.delete('/api/regears/delete/:id', (req, res) => {
    const regearItemId = req.params.id;
    db.run("DELETE FROM regear_items WHERE id = ?", [regearItemId], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) {
            return res.status(404).json({ error: "삭제하려는 리기어 내역을 찾을 수 없습니다." });
        }
        res.json({ message: "해당 리기어 내역이 삭제되었습니다." });
    });
});

// 10. 자동완성용 - 모든 멤버의 이름 조회
app.get('/api/autocomplete/members', (req, res) => {
    db.all("SELECT character_name FROM members ORDER BY character_name ASC", [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows.map(r => r.character_name));
    });
});

// 11. 자동완성용 - 특정 슬롯 타입에 맞는 아이템 조회 (slot 컬럼명 교정 완료)
app.get('/api/autocomplete/items/:slot', (req, res) => {
    const slot = req.params.slot; // weapon, off_hand, helmet, armor, shoes
    db.all("SELECT item_name FROM items WHERE slot = ? ORDER BY item_name ASC", [slot], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows.map(r => r.item_name));
    });
});

/* ================= [ 제작 관리 탭 전용 실시간 연산 API ] ================= */

// [7번 취합] 선택된 매싱들의 리기어 아이템 일괄 카운팅 (weapon 컬럼 반영 완료)
app.post('/api/craft/summary', (req, res) => {
    const { massing_ids } = req.body;
    if (!massing_ids || massing_ids.length === 0) return res.json([]);

    const placeholders = massing_ids.map(() => '?').join(',');
    const query = `
        SELECT item_name, COUNT(*) as item_count FROM (
            SELECT weapon AS item_name FROM regear_items WHERE massing_id IN (${placeholders}) AND weapon IS NOT NULL
            UNION ALL
            SELECT off_hand AS item_name FROM regear_items WHERE massing_id IN (${placeholders}) AND off_hand IS NOT NULL
            UNION ALL
            SELECT helmet AS item_name FROM regear_items WHERE massing_id IN (${placeholders}) AND helmet IS NOT NULL
            UNION ALL
            SELECT armor AS item_name FROM regear_items WHERE massing_id IN (${placeholders}) AND armor IS NOT NULL
            UNION ALL
            SELECT shoes AS item_name FROM regear_items WHERE massing_id IN (${placeholders}) AND shoes IS NOT NULL
        ) WHERE item_name != '' GROUP BY item_name
    `;

    const params = [...massing_ids, ...massing_ids, ...massing_ids, ...massing_ids, ...massing_ids];
    
    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// [8번 자원 매칭] 특정 아이템의 기본 도감 정보 조회
app.get('/api/items/spec/:name', (req, res) => {
    db.get("SELECT * FROM items WHERE item_name = ?", [req.params.name], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(row);
    });
});

// [지급 탭용 취합] 선택된 매싱들의 리기어 내역을 유저별 박스 위치와 함께 묶어서 조회
app.post('/api/regear/delivery', (req, res) => {
    const { massing_ids } = req.body;
    if (!massing_ids || massing_ids.length === 0) return res.json([]);

    const placeholders = massing_ids.map(() => '?').join(',');
    
    // members 테이블과 JOIN하여 구역(area), 번호(number)를 함께 가져옵니다.
    const query = `
        SELECT 
            m.regear_box_area AS area,
            m.regear_box_number AS box,
            r.character_name AS user_name,
            r.weapon, r.off_hand, r.helmet, r.armor, r.shoes
        FROM regear_items r
        LEFT JOIN members m ON r.character_name = m.character_name
        WHERE r.massing_id IN (${placeholders})
        ORDER BY m.regear_box_area ASC, m.regear_box_number ASC, r.character_name ASC
    `;

    db.all(query, massing_ids, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        
        // 프론트에서 표현하기 좋게 유저 이름별로 장비들을 한 보따리로 묶어주는 그룹화 가공 작업
        const deliveryMap = {};
        
        rows.forEach(row => {
            const key = row.user_name;
            if (!deliveryMap[key]) {
                deliveryMap[key] = {
                    area: row.area || '미지정',
                    box: row.box || '미지정',
                    user_name: row.user_name,
                    status: row.status,
                    items: []
                };
            }
            // 유저가 신청한 장비 부위들 중 존재하는 것만 쏙쏙 리스트에 누적
            if (row.weapon) deliveryMap[key].items.push(`[무기] ${row.weapon}`);
            if (row.off_hand) deliveryMap[key].items.push(`[보조] ${row.off_hand}`);
            if (row.helmet) deliveryMap[key].items.push(`[머리] ${row.helmet}`);
            if (row.armor) deliveryMap[key].items.push(`[갑옷] ${row.armor}`);
            if (row.shoes) deliveryMap[key].items.push(`[신발] ${row.shoes}`);
        });

        // 객체 지도를 다시 깔끔한 배열 형태로 변환해서 반환
        res.json(Object.values(deliveryMap));
    });
});

// [리기어 지급 탭 - 특정 유저의 상태 일괄 변경 API (완료 / 대기중)]
app.put('/api/regears/status', (req, res) => {
    const { massing_ids, character_name, status } = req.body; // status는 '완료' 또는 '대기중'
    if (!massing_ids || massing_ids.length === 0 || !character_name) {
        return res.status(400).json({ error: "필수 데이터가 누락되었습니다." });
    }

    const placeholders = massing_ids.map(() => '?').join(',');
    const query = `
        UPDATE regear_items 
        SET status = ? 
        WHERE character_name = ? AND massing_id IN (${placeholders})
    `;

    db.run(query, [status, character_name, ...massing_ids], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true, message: `상태가 [${status}]로 변경되었습니다.` });
    });
});

// [➕ 신규 추가] 자원 리스트의 실시간 단가 일괄 조회 API
app.post('/api/materials/prices', (req, res) => {
    const { material_keys } = req.body; // 파라미터 예시: [{"name": "주괴", "tier": 8, "enchant": 1}, ...]
    if (!material_keys || material_keys.length === 0) return res.json({});

    // 여러 개의 재료를 한 번에 쿼리하기 위한 동적 조건 생성
    const conditions = material_keys.map(() => '(material_name = ? AND tier = ? AND enchant = ?)').join(' OR ');
    const query = `SELECT material_name, tier, enchant, price FROM materials WHERE ${conditions}`;

    const params = [];
    material_keys.forEach(mat => {
        params.push(mat.name, mat.tier, mat.enchant);
    });

    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        
        // 프론트에서 금액을 빠르게 매칭할 수 있도록 맵 형태로 변환해서 반환
        // 예시: { "주괴_8_1": 15000, "가죽_8_1": 18000 }
        const priceMap = {};
        rows.forEach(row => {
            priceMap[`${row.material_name}_${row.tier}_${row.enchant}`] = row.price;
        });
        res.json(priceMap);
    });
});

// 서버 시작
app.listen(PORT, () => {
    console.log(`알비온 대시보드 서버 가동 중! http://localhost:${PORT}`);
});