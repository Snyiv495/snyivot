/*****************
    activity.js
    スニャイヴ
    2026/08/30
*****************/

module.exports = {
    exe : execute,
    autoComplete : autoComplete
}

const gui = require("../core/gui");
const utils = require("../core/utils");

// アクティビティ実行
async function execute(trigger, map){
    try{
        const system_id = utils.getSystemId(trigger);

        // アクティビティ起動
        if(system_id === "activity_launch"){
            await trigger.launchActivity();
            return;
        }

        // GUI送信
        await utils.sendGUI(trigger, gui.create(map, system_id));
        
        return;

    }catch(e){
        throw new Error(`gyotaku.js => execute() \n ${e}`);
    }
}

// コマンド補助
async function autoComplete(interaction, map){
    try{
        const focus_opt = interaction.options.getFocused(true);

    }catch(e){
        throw new Error(`gyotaku.js => autoComplete() \n ${e}`);
    }

    throw new Error(`gyotaku.js => autoComplete() \n not define option`);
}