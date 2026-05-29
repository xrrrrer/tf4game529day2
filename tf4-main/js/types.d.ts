// === js/types.d.ts — TF4 出道备战模拟器 类型定义 ===
// Phase 5a: TypeScript 类型声明，为后续 Vue3/TS 迁移提供类型基础
// 零依赖、零运行时开销，仅用于 IDE 智能提示和构建时类型检查

// ==================== 基础 NPC 类型 ====================

/** 原始练习生模板（来自 ORIGINAL_TRAINEES） */
interface TraineeTemplate {
    id: number;
    name: string;
    age: number | null;
    voice: number;
    dance: number;
    rap: number;
    expr: number;
    popularity: number;
    room: string | null;
    focus: string;
    personality: string;
    group: '高位' | '中位' | '低位';
    emoji: string;
    birthday: string; // YYYY-MM-DD
    isClassmate: boolean;
}

/** NPC 关系子结构 */
interface NpcRelationship {
    trust: number;        // 信任值（唯一源）
    jealousy: number;     // 冻结-预留
    dependence: number;   // 依赖值（唯一源）
    distance: number;     // 冻结-预留
    resentment: number;   // 冻结-预留
}

/** NPC 心理子结构 */
interface NpcMental {
    stress: number;       // 压力值（唯一源）
    anxiety: number;      // 冻结-预留
    confidence: number;   // 自信值（唯一源）
    jealousy: number;     // 冻结-性格嫉妒
    dependence: number;   // 冻结-性格依赖
    burnout: number;      // 冻结-预留
}

/** NPC 隐藏特质（全部冻结） */
interface NpcHiddenTraits {
    possessive: number;
    inferiority: number;
    manipulative: number;
    paranoid: number;
    peoplePleaser: number;
}

/** NPC 职业子结构 */
interface NpcCareer {
    vocal: number;          // 镜像 npc.voice（只读）
    dance: number;          // 镜像 npc.dance（只读）
    rap: number;            // 镜像 npc.rap（只读）
    stagePresence: number;  // 舞台表现（唯一源）
    varietySense: number;   // 综艺感（延迟）
    professionalism: number;// 职业素养（延迟）
    stamina: number;        // 体能（延迟）
}

/** 运行时 NPC 状态 */
interface NpcState extends TraineeTemplate {
    friend: number;              // 好感值（唯一源）
    love: number;                // 恋爱值（唯一源）
    vinegar: number;             // 醋意值（唯一源）
    status: NpcStatus;           // 情绪状态（唯一源）
    cpWith: string | null;       // CP 对象名
    cpLove: number;              // CP 恋爱值
    isMaster?: boolean;          // 是否为主控
    relationship: NpcRelationship;
    mental: NpcMental;
    hiddenTraits: NpcHiddenTraits;
    career: NpcCareer;
    memories: any[];             // 延迟-未激活
    careerSummary: string;
    mood: string;                // 冻结-勿用，请用 status
}

type NpcStatus = '稳健' | '微内耗' | '上升期' | '内耗' | '紧绷';

// ==================== 工作人员 / 粉丝 NPC ====================

interface StaffNpc {
    id: string;
    name: string;
    role: string;
    personality: string;
    emoji: string;
}

interface FanLeaderNpc {
    id: string;
    name: string;
    focus: string;
    personality: string;
    emoji: string;
}

interface ObserverNpc {
    id: string;
    name: string;
    focus: string;
    personality: string;
    emoji: string;
}

interface FansiteNpc {
    id: string;
    name: string;
    focus: string;
    personality: string;
    emoji: string;
}

// ==================== 时间线阶段 ====================

interface TimelinePhase {
    id: number;
    name: string;
    emoji: string;
    desc: string;
    startDate: string;       // YYYY-MM-DD
    endDate: string;
    daySpan: [number, number];
    speedLabel: string;
    eventPool: string;
    progressRange: [number, number];
    specialEvents: string[];
    riskMod: number;
    heatMod: number;
    slowMotion?: boolean;
    intenseMode?: boolean;
    skillGrowth?: boolean;
    schoolMode?: boolean;
}

// ==================== 好感阈值 ====================

interface FriendThresholds {
    LOVE_ACTIVATE: number;        // 恋爱线激活阈值 (60)
    CHAT_WARM_TONE: number;       // 亲密语气阈值 (65)
    TARGET_SWITCH_FRIEND: number; // 站姐换担好感阈值 (70)
    TARGET_SWITCH_LOVE: number;   // 站姐换担恋爱阈值 (30)
}

// ==================== 赛道配置 ====================

interface TrackPermissions {
    chatNPCMinFriend: number;
    chatClassmateBypass: boolean;
    chatStaffAvailable: boolean;
    chatFansiteAvailable: boolean;
    chatFanLeaderAvailable: boolean;
    chatObserverAvailable: boolean;
    chatModes: string[];
    canSwitchTarget: boolean;
    staffRelDefault?: number;
}

interface TrackConfig {
    baseFriend: number;
    baseLove: number;
    friendMods: Record<string, number>;
    attrs: Record<string, number>;
    desc: string;
    canInfiltrate: boolean;
    chatType: string;
    isOneSidedLove?: boolean;
    isObserver?: boolean;
    permissions: TrackPermissions;
    staffRelDefault?: number;
}

type IdentityType = '随行助理' | '物料导演' | '前线站姐' | '同校同学' | '深度观察者' | '现役练习生';

// ==================== 世界状态 ====================

interface WorldState {
    phaseName: string;
    atmosphere: number;
    tension: number;
    publicOpinion: number;
    cpTrend: number;
    survivalPressure: number;
}

interface CompanyState {
    favoritism: number;
    strictness: number;
    cpMarketing: number;
    controversyLevel: number;
    eliminationRate: number;
    pushTargets: string[];
    abandonTargets: string[];
}

interface FandomSubState {
    stanFans: number;
    cpFans: number;
    groupFans: number;
    antiFans: number;
    casual: number;
}

interface ForumSubState {
    exposé: number;
    cpTalk: number;
    hotSearch: number;
    drama: number;
}

interface MediaSubState {
    marketing: number;
    interview: number;
    rumor: number;
    leak: number;
}

interface SocialState {
    fandomWar: number;
    mediaAttention: number;
    forumChaos: number;
    publicFavor: number;
    fandoms: FandomSubState;
    forums: ForumSubState;
    media: MediaSubState;
    hotSearch: string[];
}

interface GroupAtmosphere {
    harmony: number;
    pressure: number;
    coldWar: number;
    dependency: number;
    fracture: number;
}

interface AiDirector {
    pacing: number;
    emotionalCurve: number;
    sweetnessWeight: number;
    tragedyWeight: number;
    blackoutRisk: number;
}

// ==================== 玩家状态 ====================

interface PlayerFocus {
    career: number;
    romance: number;
    friendship: number;
    survival: number;
}

interface PlayerState {
    identityType: IdentityType | '';
    masterName: string;
    playerAttributes: Record<string, number>;
    playerFocus: PlayerFocus;
    trackConfig: TrackConfig | null;
    masterNpcId: number | null;
    primaryTarget: number | null;
    selectedClassmate: number | null;
    learnedSkills: string[];
    fansiteTargetType: 'general' | 'single' | 'cp';
    chatHistory: Record<string, ChatMessage[]>;
    staffRelations: Record<string, number>;
    fansiteRelations: Record<string, number>;
    observerRelations: Record<string, number>;
    temporaryDislike: Record<string, number>;
}

// ==================== 世界/社交/AI/UI ====================

interface PendingEvent {
    title: string;
    content: string;
}

interface WorldData {
    date: Date;
    globalRisk: number;
    globalHeat: number;
    currentPhaseIndex: number;
    phaseJustChanged: boolean;
    triggeredEvents: string[];
    roundCount: number;
    infiltrationCooldown: number;
    gameEnded: boolean;
    worldState: WorldState;
    companyState: CompanyState;
    groupAtmosphere: GroupAtmosphere;
    pendingEvents: PendingEvent[];
    roomPairs: RoomPair[];
}

interface RoomPair {
    a: NpcState;
    b: NpcState;
}

interface CpPair {
    a: string;
    b: string;
    love: number;
}

interface CpResult {
    list: CpPair[];
    mode: 'custom' | 'random';
}

interface SocialData {
    npcs: NpcState[];
    gossipLog: GossipEntry[];
    customCPs: CpPair[];
    socialState: SocialState;
}

interface AiData {
    isAiMode: boolean;
    aiConfigured: boolean;
    aiRetryCount: number;
    aiDirector: AiDirector;
}

interface RoundChange {
    type: 'npc' | 'player' | 'special';
    name: string;
    emoji: string;
    detail: string;
    reason: string;
}

interface ActionOption {
    text: string;
    npcId: number;
    changes: Partial<NpcState>;
    pChanges: Record<string, number>;
    riskMod: number;
    heatMod: number;
    style: string;
    label: string;
    isInfiltration?: boolean;
}

interface UiData {
    currentScene: string;
    selectedOptions: ActionOption[];
    roundChanges: RoundChange[];
    _cpResult: CpResult | null;
    _roundModalShown: boolean;
}

// ==================== 游戏状态主结构 ====================

/** 全局游戏状态（通过 rebridgeGameState 平铺访问） */
interface GameStateFlat {
    // player
    identityType: IdentityType | '';
    masterName: string;
    playerAttributes: Record<string, number>;
    playerFocus: PlayerFocus;
    trackConfig: TrackConfig | null;
    masterNpcId: number | null;
    primaryTarget: number | null;
    selectedClassmate: number | null;
    learnedSkills: string[];
    fansiteTargetType: 'general' | 'single' | 'cp';
    chatHistory: Record<string, ChatMessage[]>;
    staffRelations: Record<string, number>;
    fansiteRelations: Record<string, number>;
    observerRelations: Record<string, number>;
    temporaryDislike: Record<string, number>;
    // world
    date: Date;
    globalRisk: number;
    globalHeat: number;
    currentPhaseIndex: number;
    phaseJustChanged: boolean;
    triggeredEvents: string[];
    roundCount: number;
    infiltrationCooldown: number;
    gameEnded: boolean;
    worldState: WorldState;
    companyState: CompanyState;
    groupAtmosphere: GroupAtmosphere;
    pendingEvents: PendingEvent[];
    roomPairs: RoomPair[];
    // social
    npcs: NpcState[];
    gossipLog: GossipEntry[];
    customCPs: CpPair[];
    socialState: SocialState;
    // ai
    isAiMode: boolean;
    aiConfigured: boolean;
    aiRetryCount: number;
    aiDirector: AiDirector;
    // ui
    currentScene: string;
    selectedOptions: ActionOption[];
    roundChanges: RoundChange[];
    _cpResult: CpResult | null;
    _roundModalShown: boolean;
    // root
    eventLog: EventLogEntry[];
    memorySummaries: any[];
    toJSON(): any;
}

// ==================== 八卦/爆料/回忆/聊天 ====================

interface GossipEntry {
    id: number;
    title: string;
    content: string;
    source: string;
    relatedNpcs: string[];
    date: string;
    confirmed: boolean | null;
    notes: string;
}

interface EventLogEntry {
    round: number;
    date: string;
    phase: string;
    summary: string;
    fullText: string;
    changes: RoundChange[];
}

interface ChatMessage {
    role: 'player' | 'npc';
    text: string;
}

// ==================== 存档/迁移 ====================

interface SaveMeta {
    slot: number;
    timestamp: number;
    saveDate: string;
    identityType: string;
    masterName: string;
    roundCount: number;
    version: string;
}

interface SaveData {
    version: string;
    slot: number;
    timestamp: number;
    saveDate: string;
    gameState: GameStateFlat;
}

// ==================== 选项系统 ====================

interface SettlementChanges {
    friend?: number;
    vinegar?: number;
    status?: NpcStatus;
    [key: string]: number | string | undefined;
}

// ==================== AI 服务 ====================

interface AiServiceConfig {
    base: string;
    key: string;
    model: string;
    timeoutSec: number;
}

interface AiRequestOptions {
    maxTokens?: number;
    temperature?: number;
    timeoutSec?: number;
    maxRetries?: number;
}

// ==================== Modal 系统 ====================

interface ModalQueueItem {
    title: string;
    content: string;
}

// ==================== 全局声明 ====================

declare var gameState: GameStateFlat;
declare var ORIGINAL_TRAINEES: TraineeTemplate[];
declare var STAFF_NPCS: StaffNpc[];
declare var FANLEADER_NPCS: FanLeaderNpc[];
declare var OBSERVER_NPCS: ObserverNpc[];
declare var TIMELINE_PHASES: TimelinePhase[];
declare var FRIEND_THRESHOLDS: FriendThresholds;
declare var TRACK_CONFIGS: Record<IdentityType, TrackConfig>;
declare var DEFAULT_WORLD_STATE: WorldState;
declare var DEFAULT_COMPANY_STATE: CompanyState;
declare var DEFAULT_SOCIAL_STATE: SocialState;
declare var DEFAULT_GROUP_ATMOSPHERE: GroupAtmosphere;
declare var DEFAULT_AI_DIRECTOR: AiDirector;
declare var VALID_NPC_STATUSES: NpcStatus[];
declare var ModalManager: any;
declare var ModalManager: any;
declare var EventBus: any;
declare var AISafety: any;
declare var StateSnapshot: any;
declare var AIService: any;
declare var PROMPT: any;
declare var EVENT_TEMPLATES: any;

// 全局函数声明
declare function createNpcState(base: TraineeTemplate): NpcState;
declare function rebridgeGameState(): void;
declare function escapeHtml(str: any): string;
declare function escapeAttr(str: any): string;
declare function textToHtml(str: any): string;
declare function showToast(m: string, d?: number): void;
declare function getRandomItem<T>(a: T[]): T;
declare function clamp(v: number, min: number, max: number): number;
declare function getCurrentPhase(): number;
declare function getPhaseProgress(): number;
declare function getDayAdvance(): number;
declare function addTempDislike(npcId: number | string, amt?: number): void;
declare function getTempDislike(npcId: number | string): number;
declare function safeParseAIJson(text: string): any;
declare function stripAIJson(text: string): string;
declare function updateAllAges(): void;
declare function updateDerivedWorldState(riskMod?: number, heatMod?: number): any;
declare function checkBirthdayEvents(): any[];
declare function checkPhaseTransition(): boolean;
declare function checkSpecialEvents(): any[];
declare function checkGameEnd(): boolean;
declare function assignRandomRoomsSilent(npcs: NpcState[]): RoomPair[];
declare function getSafeEventPool(phase: TimelinePhase): {text: string}[];
declare function getSafeNarrative(phase: TimelinePhase, textOverride?: string): string;
declare function extractMentionedNpcs(aiText: string, fallbackNpcs: NpcState[]): NpcState[];

// Modal
declare function openModal(title: string, content: string): void;
declare function closeModal(overlay?: Element | null): void;
declare function closeAllModals(): void;

// UI
declare function renderTopBar(): void;
declare function renderMasterStatus(): void;
declare function renderCPBox(): void;
declare function renderNPCGrid(): void;
declare function updateUI(): void;
declare function updateQuickStats(): void;
declare function toggleDataPanel(): void;
declare function updateConfirmButton(): void;
declare function updateTopBarButtons(): void;
declare function bindTopBarButtons(): void;

// NPC
declare function getFansiteNPCs(): FansiteNpc[];
declare function injectRandomEvents(): void;
declare function initNPCs(type: IdentityType, name: string, initialNpcs: TraineeTemplate[]): void;
declare function initRoomBonus(): void;

// Game Engine
declare function executeSelectedOptions(): void;
declare function generateOptionsForTrack(trackType: IdentityType, npcs: NpcState[]): ActionOption[];
declare function generateRound(title: string, textOverride?: string): Promise<void>;
declare function handleInfiltration(npcId: number): void;
declare function advanceTimeAndContinue(): void;
declare function submitCustomAction(): void;
declare function applyVinegarStatus(npc: NpcState, delta: number): boolean;
declare function activateLove(npc: NpcState, initialVal: number): boolean;
declare function executeSettlement(npcId: number, npcChanges: SettlementChanges, pChanges: Record<string, number>, riskMod: number, heatMod: number, reason?: string): void;
declare function showRoundChangesModal(): void;
declare function executeQuickAction(type: string): void;
declare function executeConfirmedAction(): void;

// AI
declare function buildRichAIPrompt(availableActions?: string[]): string;
declare function generateAIPlot(availableActions?: string[]): Promise<string>;
declare function generateAIPlotSafe(availableActions?: string[]): Promise<string>;
declare function getAIChatReply(npc: NpcState, playerText: string): Promise<string>;
declare function generateNPCResponse(npc: NpcState, pt: string): string;
declare function analyzeTalkMood(pt: string, reply: string): number;
declare function refreshActiveChat(npc: NpcState): void;

// Save
declare function saveGame(): void;
declare function confirmSave(slot: number, overwrite: boolean): void;
declare function loadGame(): void;
declare function confirmLoad(slot: number): void;
declare function confirmDelete(slot: number): void;
declare function resetGame(): void;
declare function autoSaveGame(): void;
declare function getAllSaves(): SaveMeta[];
declare function promoteSaveToNested(flat: any): any;
declare function migrateSaveData(data: any): any;

// Chat
declare function openChatFromCard(npcId: number): void;
declare function openChatSelector(): void;
declare function openTraineeChatModal(npcId: number): void;
declare function startTraineeChat(npcId: number, mode: string): void;
declare function openTalkChat(npc: NpcState): void;
declare function submitTalk(npcId: number): Promise<void>;
declare function openInfiltrateChat(npc: NpcState): void;

// Init
declare function initGame(type: IdentityType, name?: string, subType?: string): void;
declare function startGameFlow(type: IdentityType, name: string): void;
declare function initGameUI(type: IdentityType): void;
declare function applyCPs(): void;
declare function showCombinedStartModal(cpList: CpPair[], cpMode: string, roomPairs: RoomPair[], allNpcs: NpcState[]): void;
