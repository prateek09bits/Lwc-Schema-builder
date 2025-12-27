import { LightningElement } from 'lwc';

export default class SchemaBuilderApp extends LightningElement {
    isBuilderOpen = false;

    openBuilder() {
        this.isBuilderOpen = true;
    }

    handleClose() {
        this.isBuilderOpen = false;
    }
}