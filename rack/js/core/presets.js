export const PRESETS={
 'Default':{},
 'Dread':{base:{'pulse.bpmMin':44,'pulse.bpmMax':66,'drone.bright':0.15,'fx.revMix':0.55,'shaker.level':0.2,'drone.level':0.7,'strings.attack':0.3}},
 'March':{base:{'pulse.bpmMin':84,'pulse.bpmMax':120,'pulse.level':1,'shaker.level':0.8,'shaker.input':2,'drone.level':0.3,'pulse.ghost':0.7,'weapons.level':0.9}},
 'Ambient':{base:{'pulse.level':0,'shaker.level':0,'drone.level':0.85,'drone.bright':0.5,'fx.revMix':0.6,'fx.revSize':4.5,'strings.attack':0.4,'sev.level':0.7}},
 'Only drone':{base:{'pulse.level':0,'shaker.level':0,'strings.level':0,'wood.level':0,'weapons.level':0,'bass.level':0,'sev.level':0,'drone.level':0.9}},
 'Fast replay':{base:{'data.speed':300,'data.maxPer':4,'pulse.bpmMin':70,'pulse.bpmMax':110}}
};

export const DEFMOD={'drone.bright':['density',0.6],'strings.bright':['attention',0.4],'shaker.level':['rate',0.35],'fx.revMix':['darkness',0.3],'pulse.sweep':['density',0.2]};
