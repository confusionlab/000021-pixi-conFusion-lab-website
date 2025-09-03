import { Rive } from '@rive-app/canvas';

export class RiveCanvas {
    private canvas: HTMLCanvasElement;
    private rive: Rive | null = null;
    private passesValue: number;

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
        // this.canvas.style.pointerEvents = 'none';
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
            // Load the Rive file
            this.rive = new Rive({
                src: '/rive/pixitest.riv',
                canvas: this.canvas,
                autoplay: true,
                stateMachines: 'State Machine 1', // You can adjust this based on your .riv file
            });
            
            // Wait for Rive to be ready before setting inputs
            // Use setTimeout to ensure Rive is fully loaded
            setTimeout(() => {
                this.setPassesInput();
            }, 100);
            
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

    private setPassesInput(): void {
        if (this.rive) {
            try {
                // Set the "Passes" input to the specified value
                // Using the Rive API to set input values
                // Note: The exact method depends on your .riv file structure
                console.log(`Attempting to set Rive canvas ${this.canvas.id} Passes input to ${this.passesValue}`);
                
                // Try different approaches to set the input
                // Method 1: Direct input access (if available)
                if ((this.rive as any).inputs && (this.rive as any).inputs.Passes) {
                    (this.rive as any).inputs.Passes.value = this.passesValue;
                    console.log(`Successfully set Passes input using direct access`);
                    return;
                }
                // Method 2: State machine input (if available)
                else if ((this.rive as any).stateMachineInstance) {
                    const sm = (this.rive as any).stateMachineInstance;
                    if (sm && sm.inputs && sm.inputs.Passes) {
                        sm.inputs.Passes.value = this.passesValue;
                        console.log(`Successfully set Passes input using state machine`);
                        return;
                    }
                }
                // Method 3: Generic input setting (if available)
                else if ((this.rive as any).setInput) {
                    (this.rive as any).setInput('Passes', this.passesValue);
                    console.log(`Successfully set Passes input using setInput method`);
                    return;
                }
                // Method 4: Try to find any input with similar name
                else {
                    this.tryFindAndSetInput();
                }
                
            } catch (error) {
                console.warn(`Could not set Passes input for ${this.canvas.id}:`, error);
            }
        }
    }

    private tryFindAndSetInput(): void {
        try {
            // Try to explore the Rive instance structure to find inputs
            const riveAny = this.rive as any;
            
            // Log available properties for debugging
            console.log(`Available properties on Rive instance:`, Object.keys(riveAny));
            
            // Check for common input patterns
            if (riveAny.stateMachineInstances) {
                console.log(`State machine instances:`, riveAny.stateMachineInstances);
                for (const sm of riveAny.stateMachineInstances) {
                    if (sm.inputs) {
                        console.log(`Inputs in state machine:`, Object.keys(sm.inputs));
                        if (sm.inputs.Passes) {
                            sm.inputs.Passes.value = this.passesValue;
                            console.log(`Successfully set Passes input in state machine instance`);
                            return;
                        }
                    }
                }
            }
            
            console.warn(`Could not find Passes input in Rive file for ${this.canvas.id} - check your .riv file structure`);
            
        } catch (error) {
            console.warn(`Error while exploring Rive structure:`, error);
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
}
