import { Rive } from '@rive-app/canvas';

export class RiveCanvas {
    private canvas: HTMLCanvasElement;
    private rive: Rive | null = null;
    private passesValue: number;
    private mouseXProperty: any = null;
    private mouseYProperty: any = null;

    constructor(id: string, passes: number) {
        this.passesValue = passes;
        
        // Create canvas element
        this.canvas = document.createElement('canvas');
        this.canvas.id = id;
        
        // Set canvas size to match viewport
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        
        // Set CSS to match PIXI canvas exactly
        this.canvas.style.width = '100vw';
        this.canvas.style.height = '100vh';
        this.canvas.style.display = 'block';
        this.canvas.style.position = 'absolute';
        this.canvas.style.top = '0';
        this.canvas.style.left = '0';
        this.canvas.style.zIndex = '1';
        this.canvas.style.pointerEvents = 'none'; // Disable pointer events on individual canvases
        // this.canvas.style.visibility = 'hidden';
        this.canvas.style.opacity = '0';

        // Add canvas to DOM
        document.body.appendChild(this.canvas);
        
        // Load and display Rive content
        this.loadRive();
        
        // Handle resize events
        window.addEventListener('resize', () => this.handleResize());
    }

    private async loadRive(): Promise<void> {
        try {
            // Load the Rive file with data binding enabled
            this.rive = new Rive({
                src: '/rive/pixitest.riv',
                canvas: this.canvas,
                autoplay: true,
                stateMachines: 'State Machine 1', // You can adjust this based on your .riv file
                autoBind: true, // Enable data binding to get access to view model instance
                onLoad: () => {
                    // Set the passes input after Rive is loaded
                    this.setPassesInput();
                    
                    // Setup data binding for mouse coordinates
                    this.setupMouseDataBinding();
                }
            });
            
            // Log the passes value for this canvas
            console.log(`Rive canvas ${this.canvas.id} initialized with Passes value: ${this.passesValue}`);
            
        } catch (error) {
            console.error('Failed to load Rive file:', error);
        }
    }

    private handleResize(): void {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    public getCanvas(): HTMLCanvasElement {
        return this.canvas;
    }

    public setPasses(value: number): void {
        this.passesValue = value;
        console.log(`Updated Rive canvas ${this.canvas.id} Passes value to: ${this.passesValue}`);
        
        // Set the input immediately if Rive is loaded
        if (this.rive) {
            this.setPassesInput();
        }
    }

    public getPasses(): number {
        return this.passesValue;
    }

    public setZIndex(zIndex: number): void {
        this.canvas.style.zIndex = zIndex.toString();
    }

    public setVisible(visible: boolean): void {
        this.canvas.style.opacity = visible ? '1' : '0';
    }

    private setPassesInput(): void {
        if (this.rive) {
            try {
                // Get the inputs via the name of the state machine
                const inputs = (this.rive as any).stateMachineInputs('State Machine 1');
                
                if (inputs) {
                    // Find the "Passes" input
                    const passesInput = inputs.find((i: any) => i.name === 'Passes');
                    
                    if (passesInput) {
                        // Set the value of the Passes input
                        passesInput.value = this.passesValue;
                        console.log(`Successfully set Rive canvas ${this.canvas.id} Passes input to ${this.passesValue}`);
                    } else {
                        console.warn(`Passes input not found in state machine for ${this.canvas.id}`);
                        // Log available inputs for debugging
                        console.log(`Available inputs:`, inputs.map((i: any) => i.name));
                    }
                } else {
                    console.warn(`Could not get state machine inputs for ${this.canvas.id}`);
                }
                
            } catch (error) {
                console.warn(`Could not set Passes input for ${this.canvas.id}:`, error);
            }
        }
    }

    public testInputSetting(): void {
        console.log(`Testing input setting for ${this.canvas.id}...`);
        console.log(`Current passes value: ${this.passesValue}`);
        console.log(`Rive instance:`, this.rive);
        
        if (this.rive) {
            this.setPassesInput();
        } else {
            console.warn(`Rive not loaded yet`);
        }
    }

    public cleanup(): void {
        if (this.rive) {
            this.rive.stop();
            this.rive = null;
        }
        if (this.canvas.parentNode) {
            this.canvas.parentNode.removeChild(this.canvas);
        }
    }

    private setupMouseDataBinding(): void {
        if (!this.rive) return;

        try {
            // Get the auto-bound view model instance
            const vmi = (this.rive as any).viewModelInstance;
            
            if (vmi) {
                console.log(`Setting up data binding for ${this.canvas.id}`);
                
                // Try to get existing mouseX and mouseY properties, or create them if they don't exist
                try {
                    this.mouseXProperty = vmi.number("mouseX");
                    console.log(`Found existing mouseX property in ${this.canvas.id}`);
                } catch (e) {
                    console.log(`mouseX property not found in ${this.canvas.id}, will need to be created in Rive editor`);
                }
                
                try {
                    this.mouseYProperty = vmi.number("mouseY");
                    console.log(`Found existing mouseY property in ${this.canvas.id}`);
                } catch (e) {
                    console.log(`mouseY property not found in ${this.canvas.id}, will need to be created in Rive editor`);
                }
                
                // Log available properties for debugging
                const properties = vmi.properties;
                if (properties) {
                    console.log(`Available properties in ${this.canvas.id}:`, properties.map((p: any) => p.name));
                }
                
            } else {
                console.warn(`No view model instance available for ${this.canvas.id}`);
            }
            
        } catch (error) {
            console.warn(`Could not setup mouse data binding for ${this.canvas.id}:`, error);
        }
    }

    public updateMousePosition(x: number, y: number): void {
        if (this.mouseXProperty) {
            this.mouseXProperty.value = x;
            // Debug logging (can be removed in production)
            if (Math.random() < 0.01) { // Log only 1% of updates to avoid spam
                console.log(`${this.canvas.id}: Updated mouseX to ${x}`);
            }
        }
        
        if (this.mouseYProperty) {
            this.mouseYProperty.value = y;
            // Debug logging (can be removed in production)
            if (Math.random() < 0.01) { // Log only 1% of updates to avoid spam
                console.log(`${this.canvas.id}: Updated mouseY to ${y}`);
            }
        }
    }
}
