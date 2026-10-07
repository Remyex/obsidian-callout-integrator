// noinspection JSIgnoredPromiseFromCall
import {App, Plugin, PluginSettingTab, Setting} from "obsidian";

export interface CalloutIntegratorSettings {
    ankiIdPrefix: string;
    ankiTagsPrefix: string;
    deleteMarker: string;
}

export const DEFAULT_SETTINGS: CalloutIntegratorSettings = {
    ankiIdPrefix: "<!--ID:",
    ankiTagsPrefix: "<!--Tags:",
    deleteMarker: "DELETE"
};

export interface ICalloutIntegratorPlugin {
    settings: CalloutIntegratorSettings;

    saveSettings(): Promise<void>;
}

export class CalloutIntegratorSettingTab extends PluginSettingTab {
    caller: ICalloutIntegratorPlugin;

    constructor(app: App, plugin: Plugin & ICalloutIntegratorPlugin) {
        super(app, plugin);
        this.caller = plugin;
    }

    // noinspection JSUnusedGlobalSymbols
    public getSettingDefinitions() {
        return [] as never[];
    }

    display(): void {
        const {containerEl} = this;
        containerEl.empty();

        void new Setting(containerEl).setName("Anki integration").setHeading();

        void new Setting(containerEl)
            .setName("Anki ID prefix")
            .setDesc("Prefix used to identify Anki IDs. These lines will be protected from blockquote wrapping.")
            .addText(text => {
                void text
                    .setPlaceholder("<!--ID:")
                    .setValue(this.caller.settings.ankiIdPrefix || "<!--ID:")
                    .onChange(async (value) => {
                        this.caller.settings.ankiIdPrefix = value;
                        await this.caller.saveSettings();
                    });
            });

        void new Setting(containerEl)
            .setName("Anki tags prefix")
            .setDesc("Prefix used to identify Anki tags. These lines will be protected from blockquote wrapping.")
            .addText(text => {
                void text
                    .setPlaceholder("<!--Tags:")
                    .setValue(this.caller.settings.ankiTagsPrefix || "<!--Tags:")
                    .onChange(async (value) => {
                        this.caller.settings.ankiTagsPrefix = value;
                        await this.caller.saveSettings();
                    });
            });

        void new Setting(containerEl)
            .setName("Anki delete marker")
            .setDesc("Text used to identify Anki deletion lines. These lines will be protected from blockquote wrapping.")
            .addText(text => {
                void text
                    .setPlaceholder("DELETE")
                    .setValue(this.caller.settings.deleteMarker || "DELETE")
                    .onChange(async (value) => {
                        this.caller.settings.deleteMarker = value;
                        await this.caller.saveSettings();
                    });
            });
    }
}
