/********************
    initialize.js
    スニャイヴ
    2026/12/14
********************/

module.exports = {
    exe : execute
};

const path = require("path");
const root_dir = path.join(__dirname, "../../");
const voicevox_path = path.join(root_dir, "src/integrations/voicevox");

const activity = require("./activity");
const cui = require("./cui");
const event = require("./event");
const file = require("./file");
const gui = require("./gui");
const voicevox  = require(voicevox_path);

// 初期化
async function execute(client, map){
    try{
        // 各プロパティの取得
        const json_dir = path.join(root_dir, "assets/json");
        const ai_property_json = await file.getJson(path.join(json_dir, "ai/property.json"));
        const gyotaku_property_json = await file.getJson(path.join(json_dir, "gyotaku/property.json"));
        const reaction_property_json = await file.getJson(path.join(json_dir, "reaction/property.json"));
        const read_property_json = await file.getJson(path.join(json_dir, "read/property.json"));
        map.set("ai_property_json", ai_property_json);
        map.set("gyotaku_property_json", gyotaku_property_json);
        map.set("reaction_property_json", reaction_property_json);
        map.set("read_property_json", read_property_json);
        
        // READMEの取得
        const readme_md = await file.mergeMarkdowns(path.join(root_dir, "docs"), ["server.md"]);
        map.set("readme_md", readme_md);

        // VOICEVOXスピーカーの取得
        const voicevox_speakers = await voicevox.getSpeakers();
        map.set("voicevox_speakers", voicevox_speakers.data);

        // 表示モジュールの取得
        const viewer_dir = path.join(root_dir, "src/viewers");
        map.set("viewer_modules",
            {
                "activity" : require(path.join(viewer_dir, "activity")),
                "ai" : require(path.join(viewer_dir, "ai")),
                "faq" : require(path.join(viewer_dir, "faq")),
                "gyotaku" : require(path.join(viewer_dir, "gyotaku")),
                "fortune": require(path.join(viewer_dir, "fortune")),
                "reaction" : require(path.join(viewer_dir, "reaction")),
                "read": require(path.join(viewer_dir, "read"))
            }
        );

        // CUIの登録
        await cui.exe(client);

        // GUIの登録
        await gui.exe(map);

        // eventの登録
        await event.exe(client, map);

        // activityの登録
        await activity.exe(client, map);

        return;

    }catch(e){
        throw new Error(`initialize.js => execute() \n ${e}`);
    }
}